package app.hudsonhavoc.game;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Returns "true" when the game has used the event; see src/platform/phoneApp.ts. */
    private static final String SEND_BACK_BUTTON =
        "!window.dispatchEvent(new Event('backbutton', { cancelable: true }))";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        getBridge().getWebView().evaluateJavascript(SEND_BACK_BUTTON, (used) -> {
                            if (!"true".equals(used)) {
                                moveTaskToBack(true);
                            }
                        });
                    }
                }
            );
    }
}
