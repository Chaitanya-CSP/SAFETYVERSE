using UnityEngine;

namespace SafetyVerse.Mobile.Core
{
    /// <summary>
    /// Persists worker accessibility preferences (large text, voice guidance)
    /// across app restarts in SQLite local_app_state.
    /// </summary>
    public sealed class AccessibilityAndAudioController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;
        [SerializeField] private AudioSource voiceGuidanceSource;

        public bool LargeTextEnabled { get; private set; }
        public bool VoiceGuidanceEnabled { get; private set; } = true;

        public void LoadPreferences()
        {
            LargeTextEnabled = bootstrap.Persistence.GetAppState("acc_large_text", "0") == "1";
            VoiceGuidanceEnabled = bootstrap.Persistence.GetAppState("acc_voice_guidance", "1") == "1";
        }

        public void SetLargeText(bool enabled)
        {
            LargeTextEnabled = enabled;
            bootstrap.Persistence.SetAppState("acc_large_text", enabled ? "1" : "0");
        }

        public void SetVoiceGuidance(bool enabled)
        {
            VoiceGuidanceEnabled = enabled;
            bootstrap.Persistence.SetAppState("acc_voice_guidance", enabled ? "1" : "0");
            if (!enabled && voiceGuidanceSource != null && voiceGuidanceSource.isPlaying)
            {
                voiceGuidanceSource.Stop();
            }
        }

        public void PlayCue(AudioClip clip)
        {
            if (!VoiceGuidanceEnabled || voiceGuidanceSource == null || clip == null) return;
            voiceGuidanceSource.clip = clip;
            voiceGuidanceSource.Play();
        }
    }
}
