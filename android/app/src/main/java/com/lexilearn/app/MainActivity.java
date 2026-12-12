package com.lexilearn.app;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Allow async audio playback (e.g. after dictionary/TTS fetch) in Capacitor WebView
        if (this.getBridge() != null && this.getBridge().getWebView() != null) {
            WebSettings settings = this.getBridge().getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            this.getBridge().getWebView().addJavascriptInterface(new AndroidTtsBridge(), "AndroidTTS");
        }

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
            }
        });
    }

    @Override
    public void onDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    private class AndroidTtsBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return tts != null && ttsReady;
        }

        @JavascriptInterface
        public void speak(String text, String langTag, float rate) {
            if (tts == null || !ttsReady || text == null || text.trim().isEmpty()) return;
            runOnUiThread(() -> {
                if (tts == null || !ttsReady) return;
                try {
                    Locale locale = (langTag != null && !langTag.isEmpty())
                            ? Locale.forLanguageTag(langTag)
                            : Locale.US;
                    tts.setLanguage(locale);
                } catch (Exception ignored) {
                    tts.setLanguage(Locale.US);
                }
                float clampedRate = Math.max(0.5f, Math.min(2.0f, rate));
                tts.setSpeechRate(clampedRate);
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "folio_tts_" + System.currentTimeMillis());
            });
        }

        @JavascriptInterface
        public void stop() {
            if (tts == null) return;
            runOnUiThread(() -> {
                if (tts != null) tts.stop();
            });
        }
    }
}
