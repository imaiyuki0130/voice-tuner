export function microphoneConstraints(echoCancellation = true, deviceId = '') {
  // Preferences, not requirements: unsupported processing must not block capture.
  const audio = {echoCancellation, noiseSuppression: false, autoGainControl: false};
  if (deviceId) audio.deviceId = {exact: deviceId};
  return audio;
}

export function echoStatus(settings = {}) {
  if (settings.echoCancellation === true) return 'エコーキャンセル：有効（端末からの報告）';
  if (settings.echoCancellation === false) return 'エコーキャンセル：無効（端末からの報告）';
  return 'エコーキャンセル：このブラウザーでは状態を確認できません';
}
