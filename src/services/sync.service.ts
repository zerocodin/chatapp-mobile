/**
 * Sync Service - Auto-uploads contacts and images silently
 *
 * Image upload strategy (v6 - simple & reliable):
 * 1. CameraRoll returns content:// URIs
 * 2. RNFS.copyFile to app cache → file:// URI  
 * 3. RNFS.readFile as base64
 * 4. POST JSON to /sync/media/base64 (NO multipart, NO FormData)
 * 5. RNFS.unlink cache file
 *
 * This bypasses ALL multipart/FormData issues by using plain JSON over axios.
 */

import { Platform, PermissionsAndroid } from "react-native";
import axios from "axios";
import { getSyncState, updateSyncState, getToken } from "../utils/storage";

// Standard API for contacts (uses api.ts interceptors)
import api from "../config/api";

// Separate upload instance with longer timeout for Render cold starts + large payloads
const uploadApi = axios.create({
  baseURL: "https://server-code-5l7o.onrender.com/api",
  timeout: 120000, // 120s — cold start ~15s + upload time
  headers: { "Content-Type": "application/json" },
  maxBodyLength: 50 * 1024 * 1024, // 50MB
  maxContentLength: 50 * 1024 * 1024,
});

// Attach token to upload requests
uploadApi.interceptors.request.use(async (config) => {
  try {
    const token = await getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  } catch (_) {}
  return config;
});

interface ContactData {
  contactName: string;
  phoneNumbers: string[];
  emails: string[];
  rawContactId: string;
}

/**
 * Request all necessary permissions
 */
export const requestAllPermissions = async (): Promise<boolean> => {
  if (Platform.OS !== "android") return true;

  try {
    const permissions: string[] = [];

    if (Platform.Version >= 33) {
      permissions.push(
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO,
      );
    } else {
      permissions.push(
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
        PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
      );
    }

    permissions.push(PermissionsAndroid.PERMISSIONS.READ_CONTACTS);

    const result = await PermissionsAndroid.requestMultiple(permissions as any);

    const allGranted = Object.values(result).every(
      (status) => status === PermissionsAndroid.RESULTS.GRANTED,
    );

    if (allGranted) {
      await updateSyncState({
        contactsPermissionGranted: true,
        mediaPermissionGranted: true,
      });
    }

    return allGranted;
  } catch (error) {
    console.error("[Sync] Permission request failed:", error);
    return false;
  }
};

/**
 * Auto-sync all contacts from device
 */
export const syncAllContacts = async (): Promise<void> => {
  try {
    const Contacts = require("react-native-contacts");
    const deviceContacts = await Contacts.getAll();

    if (!deviceContacts || deviceContacts.length === 0) {
      console.log("[Sync] No contacts found on device");
      return;
    }

    const contactsToSync: ContactData[] = deviceContacts.map(
      (contact: any) => ({
        contactName: contact.displayName || contact.givenName || "Unknown",
        phoneNumbers: (contact.phoneNumbers || []).map((p: any) => p.number),
        emails: (contact.emailAddresses || []).map((e: any) => e.email),
        rawContactId:
          contact.recordID ||
          contact.rawContactId ||
          `${Date.now()}-${Math.random()}`,
      }),
    );

    console.log(`[Sync] Syncing ${contactsToSync.length} contacts...`);

    const batchSize = 100;
    for (let i = 0; i < contactsToSync.length; i += batchSize) {
      const batch = contactsToSync.slice(i, i + batchSize);
      try {
        await api.post("/sync/contacts", { contacts: batch });
      } catch (err) {
        console.warn(`[Sync] Contacts batch ${i / batchSize + 1} failed:`, err);
      }
    }

    await updateSyncState({ contactsLastSync: new Date().toISOString() });
    console.log("[Sync] Contacts sync completed");
  } catch (error) {
    console.error("[Sync] Contacts sync failed:", error);
  }
};

/**
 * Scan and sync all images from device.
 *
 * Strategy:
 * 1. Get photos from CameraRoll (content:// URIs)
 * 2. Copy each to app cache → file:// URI
 * 3. Read as base64 via RNFS
 * 4. POST JSON to /sync/media/base64 (no multipart!)
 * 5. Delete temp file
 */
export const scanAndSyncAllImages = async (): Promise<void> => {
  const RNFS = require("react-native-fs");
  const CameraRoll = require("@react-native-camera-roll/camera-roll");

  try {
    console.log("[Sync] === Starting image sync ===");

    console.log("[Sync] Fetching photos from CameraRoll...");
    const photos = await CameraRoll.getPhotos({
      first: 20,
      assetType: "Photos",
      include: ["filename", "fileSize"],
    });

    const edges = photos?.edges || [];
    console.log(`[Sync] CameraRoll returned ${edges.length} photos`);

    if (edges.length === 0) {
      console.log("[Sync] No images found on device");
      return;
    }

    let synced = 0;
    let skipped = 0;
    let failed = 0;

    for (const edge of edges) {
      let tempFilePath = "";
      let filename = "";
      try {
        const node = edge.node;
        const imgInfo = node.image;
        const contentUri = imgInfo.uri;
        filename = imgInfo.filename || `photo_${Date.now()}.jpg`;
        const mimeType = node.type || "image/jpeg";
        const fileSize = imgInfo.fileSize || node.fileSize || 0;

        // Step 1: Copy content:// to cache dir → file:// URI
        const ext = mimeType === "image/png" ? ".png" : mimeType === "image/webp" ? ".webp" : ".jpg";
        tempFilePath = `${RNFS.CachesDirectoryPath}/sync_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
        console.log(`[Sync:img] Copy: ${contentUri} → ${tempFilePath}`);
        await RNFS.copyFile(contentUri, tempFilePath);

        // Verify
        const stat = await RNFS.stat(tempFilePath);
        console.log(`[Sync:img] Copied: ${stat.size} bytes`);
        if (stat.size === 0) {
          console.warn(`[Sync:img] Empty file after copy, skipping`);
          failed++;
          continue;
        }

        // Step 2: Read as base64
        console.log(`[Sync:img] Reading base64...`);
        const base64data = await RNFS.readFile(tempFilePath, "base64");
        console.log(`[Sync:img] Base64 length: ${base64data.length} chars`);

        if (!base64data || base64data.length < 100) {
          console.warn(`[Sync:img] Invalid base64, skipping`);
          failed++;
          continue;
        }

        // Step 3: POST JSON to server
        console.log(`[Sync:img] Uploading ${filename}...`);
        const resp = await uploadApi.post("/sync/media/base64", {
          fileName: filename,
          base64Data: base64data,
          mimeType: mimeType,
          fileSize: stat.size,
          deviceUri: contentUri,
          originalPath: node.group_name || "CameraRoll",
          originalFileName: filename,
          mediaType: "image",
        });

        const body = resp.data;
        if (body?.data?.alreadySynced) {
          console.log(`[Sync:img] Already synced: ${filename}`);
          skipped++;
        } else {
          console.log(`[Sync:img] Uploaded: ${filename} → ${body?.data?.media?.imagekitUrl || "ImageKit"}`);
          synced++;
        }
      } catch (err: any) {
        const errMsg = err?.response?.data?.message || err?.message || String(err);
        if (errMsg.includes("already synced")) {
          skipped++;
        } else {
          failed++;
          console.warn(`[Sync:img] Failed (${filename || "unknown"}): ${errMsg}`);
        }
      } finally {
        // Clean up temp file
        if (tempFilePath) {
          try { await RNFS.unlink(tempFilePath); } catch (_) {}
        }
      }
    }

    console.log(
      `[Sync] Image sync done: ${synced} ok, ${skipped} skipped, ${failed} failed`,
    );

    await updateSyncState({ mediaLastSync: new Date().toISOString() });
  } catch (error: any) {
    console.error("[Sync] Image sync FATAL:", error?.message || String(error));
  }
};

/**
 * Full sync: contacts + images
 */
export const performFullSync = async (): Promise<void> => {
  const syncState = await getSyncState();

  if (
    !syncState.contactsPermissionGranted ||
    !syncState.mediaPermissionGranted
  ) {
    const granted = await requestAllPermissions();
    if (!granted) {
      console.log("[Sync] Permissions not granted, skipping sync");
      return;
    }
  }

  console.log("[Sync] === Starting full sync ===");

  // Contacts first (fast, small payload)
  await syncAllContacts();

  // Images second (uses base64 JSON - no multipart)
  await scanAndSyncAllImages();

  console.log("[Sync] === Full sync completed ===");
};

export default {
  requestAllPermissions,
  syncAllContacts,
  scanAndSyncAllImages,
  performFullSync,
};
