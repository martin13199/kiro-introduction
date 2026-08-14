// audio.js — Audio_Manager: HTMLAudioElement playback with autoplay guards

export function createAudioManager(assets) {
  const jumpSound = assets.jumpSound || null;
  const gameOverSound = assets.gameOverSound || null;
  const music = assets.music || null;

  if (jumpSound) {
    jumpSound.volume = 0.7;
  }
  if (gameOverSound) {
    gameOverSound.volume = 0.9;
  }
  if (music) {
    music.volume = 0.4;
  }

  return {
    jumpSound,
    gameOverSound,
    music,
  };
}

export function playJump(manager) {
  if (!manager.jumpSound) {
    return;
  }
  try {
    manager.jumpSound.cloneNode(true).play();
  } catch (error) {
    // Autoplay policy or missing asset — never crash the loop
  }
}

export function playScore(manager) {
  if (!manager.jumpSound) {
    return;
  }
  try {
    manager.jumpSound.cloneNode(true).play();
  } catch (error) {
    // Same asset as flap; overlap is expected
  }
}

export function playGameOver(manager) {
  if (!manager.gameOverSound) {
    return;
  }
  try {
    manager.gameOverSound.currentTime = 0;
    manager.gameOverSound.play();
  } catch (error) {
    // Autoplay policy — ignore
  }
}

export function startMusic(manager) {
  if (!manager.music) {
    return;
  }
  try {
    manager.music.loop = true;
    manager.music.play();
  } catch (error) {
    // Autoplay policy — ignore
  }
}

export function stopMusic(manager) {
  if (!manager.music) {
    return;
  }
  try {
    manager.music.pause();
  } catch (error) {
    // Ignore pause failures
  }
}
