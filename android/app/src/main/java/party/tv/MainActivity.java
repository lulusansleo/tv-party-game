package party.tv;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Shows the game full screen. The game's files are inside the app. */
public class MainActivity extends Activity {
    /** Reserved by Google for pages inside apps. The page needs an https address for some browser features. */
    private static final String HOST = "appassets.androidplatform.net";

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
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
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return HOST.equals(url.getHost()) ? file(url.getPath().substring(1)) : null;
            }
        });
        setContentView(web);
        open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Opening the app again from the TV's menu should not restart a game.
        if (intent.hasExtra("server")) open(intent);
    }

    /** "npm run tv" passes this computer's address, to try changes without building a new app. */
    private void open(Intent intent) {
        String server = intent.getStringExtra("server");
        web.loadUrl(server == null ? "https://" + HOST + "/tv.html" : "http://" + server + "/tv");
    }

    private WebResourceResponse file(String path) {
        // The browser refuses to run scripts without the right type.
        String type = path.endsWith(".html") ? "text/html"
                : path.endsWith(".js") ? "text/javascript"
                : path.endsWith(".css") ? "text/css"
                : "application/octet-stream";
        try {
            return new WebResourceResponse(type, "utf-8", getAssets().open(path));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
