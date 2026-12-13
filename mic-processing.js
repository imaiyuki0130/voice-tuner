export function microphoneConstraints(echoCancellation = true, deviceId = '', stereo = false) {
  // Preferences, not requirements: unsupported processing must not block capture.
  // Picking one input of an audio interface needs both channels kept apart, and echo cancellation would fold them to mono.
  const audio = {echoCancellation: stereo ? false : echoCancellation, noiseSuppression: false, autoGainControl: false};
  if (stereo) audio.channelCount = {ideal: 2};
  if (deviceId) audio.deviceId = {exact: deviceId};
  return audio;
}

export function echoStatus(settings = {}) {
  if (settings.echoCancellation === true) return 'エコーキャンセル：有効（端末からの報告）';
  if (settings.echoCancellation === false) return 'エコーキャンセル：無効（端末からの報告）';
  return 'エコーキャンセル：このブラウザーでは状態を確認できません';
}
