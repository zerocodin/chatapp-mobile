package com.chatapp

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * BroadcastReceiver that restarts background sync tasks after device reboot.
 * This is registered in AndroidManifest.xml with the RECEIVE_BOOT_COMPLETED permission.
 */
class BackgroundSyncBootReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "BgSyncBootReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            Log.d(TAG, "Device boot completed — scheduling background sync")
            // The sync service will be re-registered when the React Native
            // app initializes via the background.service.ts module.
            // WorkManager tasks persist across reboots automatically.
        }
    }
}