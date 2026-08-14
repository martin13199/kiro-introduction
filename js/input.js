// input.js — Input_Handler: keyboard, mouse, touch → onFlap callback

export function createInputHandler(onFlap, canvas) {
  const heldKeys = new Set();
  const target = canvas || window;

  function onKeyDown(event) {
    if (event.code !== 'Space') {
      return;
    }
    event.preventDefault();
    if (heldKeys.has('Space')) {
      return;
    }
    heldKeys.add('Space');
    onFlap();
  }

  function onKeyUp(event) {
    if (event.code === 'Space') {
      heldKeys.delete('Space');
    }
  }

  function onClick() {
    onFlap();
  }

  function onTouchStart(event) {
    event.preventDefault();
    onFlap();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  target.addEventListener('click', onClick);
  target.addEventListener('touchstart', onTouchStart, { passive: false });

  return {
    _heldKeys: heldKeys,
    _target: target,
    _onKeyDown: onKeyDown,
    _onKeyUp: onKeyUp,
    _onClick: onClick,
    _onTouchStart: onTouchStart,
    destroy() {
      destroyInputHandler(this);
    },
  };
}

export function destroyInputHandler(handler) {
  window.removeEventListener('keydown', handler._onKeyDown);
  window.removeEventListener('keyup', handler._onKeyUp);
  handler._target.removeEventListener('click', handler._onClick);
  handler._target.removeEventListener('touchstart', handler._onTouchStart);
  handler._heldKeys.clear();
}
