package party.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;

/** Shows the game full screen. Asks for the server address when it can't reach one. */
public class MainActivity extends Activity {
    private static final String SERVER = "server";

    private WebView web;
    private SharedPreferences settings;
    private AlertDialog dialog;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getPreferences(MODE_PRIVATE);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) {
            // Asks the TV for its low-delay game mode.
            getWindow().setPreferMinimalPostProcessing(true);
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(20, 18, 31));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) askForServer();
            }
        });
        setContentView(web);
        open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        open(intent);
    }

    /** "npm run tv" passes the address when it starts the app, so nobody has to type it. */
    private void open(Intent intent) {
        String passed = intent.getStringExtra(SERVER);
        if (passed != null) settings.edit().putString(SERVER, passed).apply();
        String server = settings.getString(SERVER, "");
        if (server.isEmpty()) {
            askForServer();
            return;
        }
        if (dialog != null) dialog.dismiss();
        web.loadUrl("http://" + server + "/tv");
    }

    private void askForServer() {
        if (isFinishing() || (dialog != null && dialog.isShowing())) return;
        web.setVisibility(View.INVISIBLE);
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("192.168.1.20:3000");
        input.setText(settings.getString(SERVER, ""));
        dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.address_title)
                .setMessage(R.string.address_help)
                .setView(input)
                .setPositiveButton(R.string.connect, (d, which) -> {
                    String typed = input.getText().toString().trim().replaceFirst("^https?://", "").replaceFirst("/.*$", "");
                    settings.edit().putString(SERVER, typed).apply();
                    dialog = null;
                    open(new Intent());
                })
                .setOnCancelListener(d -> finish())
                .create();
        dialog.setOnDismissListener(d -> web.setVisibility(View.VISIBLE));
        dialog.show();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
