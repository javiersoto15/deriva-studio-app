package cl.derivastudio.companion;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Capacitor pads the WebView parent when system insets cannot pass
        // through to CSS. Match the configured surface behind the light icons.
        if (getBridge() != null && getBridge().getWebView().getParent() instanceof View container) {
            String background = getBridge().getConfig().getBackgroundColor();
            if (background != null) {
                container.setBackgroundColor(Color.parseColor(background));
            }
        }
    }
}
