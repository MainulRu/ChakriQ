package bd.chakriq.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.view.textclassifier.TextClassifier;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.content.Context;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    /**
     * Preserve native selection (Copy/Select all), but remove smart actions
     * that launch Google or web search for selected text.
     */
    private static final class CopyOnlyWebView extends WebView {
        CopyOnlyWebView(Context context) {
            super(context);
        }

        private ActionMode.Callback filterSearchActions(ActionMode.Callback original) {
            return new ActionMode.Callback() {
                private void removeSearchActions(Menu menu) {
                    for (int i = menu.size() - 1; i >= 0; i--) {
                        MenuItem item = menu.getItem(i);
                        android.content.Intent intent = item.getIntent();
                        String action = intent == null ? null : intent.getAction();
                        String title = item.getTitle() == null ? "" : item.getTitle().toString();
                        String normalizedTitle = title.toLowerCase(java.util.Locale.ROOT);
                        if ("android.intent.action.PROCESS_TEXT".equals(action)
                                || "android.intent.action.WEB_SEARCH".equals(action)
                                || normalizedTitle.contains("search")
                                || normalizedTitle.contains("সার্চ")) {
                            menu.removeItem(item.getItemId());
                        }
                    }
                }

                @Override
                public boolean onCreateActionMode(ActionMode mode, Menu menu) {
                    boolean created = original.onCreateActionMode(mode, menu);
                    if (created) removeSearchActions(menu);
                    return created;
                }

                @Override
                public boolean onPrepareActionMode(ActionMode mode, Menu menu) {
                    boolean prepared = original.onPrepareActionMode(mode, menu);
                    removeSearchActions(menu);
                    return prepared;
                }

                @Override
                public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
                    return original.onActionItemClicked(mode, item);
                }

                @Override
                public void onDestroyActionMode(ActionMode mode) {
                    original.onDestroyActionMode(mode);
                }
            };
        }

        @Override
        public ActionMode startActionMode(ActionMode.Callback callback) {
            return super.startActionMode(filterSearchActions(callback));
        }

        @Override
        public ActionMode startActionMode(ActionMode.Callback callback, int type) {
            return super.startActionMode(filterSearchActions(callback), type);
        }
    }
    private WebView webView;
    private WebViewAssetLoader assetLoader;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(16, 42, 86));
        getWindow().setNavigationBarColor(Color.rgb(16, 42, 86));

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        webView = new CopyOnlyWebView(this);
        // Keep normal text selection/copy, but disable Android smart text classification
        // that adds the Google “Tap to see search results” overlay on selected MathJax text.
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            webView.setTextClassifier(TextClassifier.NO_OP);
        }
        webView.setBackgroundColor(Color.WHITE);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDefaultTextEncodingName("UTF-8");
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String host = request.getUrl().getHost();
                return host == null || !host.equals("appassets.androidplatform.net");
            }
        });

        setContentView(webView);
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
