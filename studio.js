try {
  await import('./renderer.js');
} catch (error) {
  const note = document.createElement('p');
  note.className = 'scene-fallback';
  note.setAttribute('role', 'status');
  note.textContent = '3D 미리보기를 불러오지 못했어요. 새로고침하면 다시 시도합니다.';
  document.getElementById('stage').append(note);
  console.error('Three.js preview failed to load', error);
}
await import('./app.js');
