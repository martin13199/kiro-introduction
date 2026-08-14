// assets.js — Asset_Loader: preloads images and audio
function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image: ${path}`));
    image.src = path;
  });
}

function loadAudio(path) {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const onReady = () => {
      audio.removeEventListener('canplaythrough', onReady);
      audio.removeEventListener('error', onError);
      resolve(audio);
    };
    const onError = () => {
      audio.removeEventListener('canplaythrough', onReady);
      audio.removeEventListener('error', onError);
      reject(new Error(`Failed to load audio: ${path}`));
    };
    audio.addEventListener('canplaythrough', onReady);
    audio.addEventListener('error', onError);
    audio.src = path;
    audio.load();
  });
}

export async function loadAssets() {
  const results = await Promise.allSettled([
    loadImage('assets/ghosty.png'),
    loadAudio('assets/jump.wav'),
    loadAudio('assets/game_over.wav'),
  ]);

  const labels = ['assets/ghosty.png', 'assets/jump.wav', 'assets/game_over.wav'];
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === 'rejected') {
      console.error(`Failed to load ${labels[i]}:`, results[i].reason);
    }
  }

  return {
    kiroSprite: results[0].status === 'fulfilled' ? results[0].value : null,
    jumpSound: results[1].status === 'fulfilled' ? results[1].value : null,
    gameOverSound: results[2].status === 'fulfilled' ? results[2].value : null,
  };
}
