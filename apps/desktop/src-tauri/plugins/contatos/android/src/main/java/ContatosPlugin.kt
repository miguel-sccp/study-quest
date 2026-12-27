package app.studyquest.contatos

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/**
 * Abre a lista de contatos do próprio Android. A pessoa escolhe um, e o sistema libera a leitura só daquele:
 * o app não pede a permissão de contatos e não vê o resto da agenda. Só o nome volta para a tela.
 */
@TauriPlugin
class ContatosPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun pick(invoke: Invoke) {
        try {
            startActivityForResult(invoke, Intent(Intent.ACTION_PICK, ContactsContract.Contacts.CONTENT_URI), "picked")
        } catch (ex: Exception) {
            invoke.reject(ex.message ?: "sem lista de contatos")
        }
    }

    @ActivityCallback
    fun picked(invoke: Invoke, result: ActivityResult) {
        val res = JSObject()
        try {
            val uri = if (result.resultCode == Activity.RESULT_OK) result.data?.data else null
            if (uri != null) {
                activity.contentResolver.query(uri, arrayOf(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY), null, null, null)?.use {
                    if (it.moveToFirst()) res.put("name", it.getString(0) ?: "")
                }
            }
            invoke.resolve(res)
        } catch (ex: Exception) {
            invoke.reject(ex.message ?: "nao deu para ler o contato")
        }
    }
}
