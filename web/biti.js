// Victory is a short, optional loop. Only request the 12-frame animation
// after a win. Respect reduced motion and stop on page changes.
export function reward(image, s) {
  if (!image || s.reduced) return () => {};
  const dance = new Image();
  let done = false,
    timer;
  function finish() {
    done = true;
    clearTimeout(timer);
    dance.onload = null;
    if (image.isConnected) image.src = s.packet.coach;
  }
  dance.onload = () => {
    if (done || s.reduced || document.hidden || !image.isConnected) return;
    image.src = dance.src;
    timer = setTimeout(finish, 2880);
  };
  dance.src = s.packet.dance;
  return finish;
}
