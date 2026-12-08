import { WORLD_HEIGHT, WORLD_WIDTH, clamp } from './constants.js';

export function updateAimCursor(canvas, clientX, clientY, target) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  target.x = clamp(((clientX - rect.left) / rect.width) * WORLD_WIDTH, 0, WORLD_WIDTH);
  target.y = clamp(((clientY - rect.top) / rect.height) * WORLD_HEIGHT, 0, WORLD_HEIGHT);
}

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  const pointer = {
    x: WORLD_WIDTH * 0.62,
    y: WORLD_HEIGHT * 0.5,
    leftDown: false,
    rightDown: false,
    hasMoved: false,
  };

  const pending = {
    passPressed: false,
    shotReleased: false,
    tacklePressed: false,
  };

  const onKeyDown = (event) => {
    const code = event.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
      ].includes(code)
    ) {
      event.preventDefault();
    }

    if (!keys.has(code)) {
      if (code === 'KeyJ') pending.passPressed = true;
      if (code === 'Space') pending.tacklePressed = true;
      if (code === 'KeyP' || code === 'Escape') callbacks.onTogglePause?.();
      if (code === 'KeyR') callbacks.onRestart?.();
      if (code === 'KeyM') callbacks.onToggleMute?.();
      if (code === 'Digit1') callbacks.onSelectFormation?.('diamond');
      if (code === 'Digit2') callbacks.onSelectFormation?.('press');
      if (code === 'Digit3') callbacks.onSelectFormation?.('counter');
      if (code === 'Enter') callbacks.onConfirm?.();
    }
    keys.add(code);
  };

  const onKeyUp = (event) => {
    const code = event.code;
    if (code === 'KeyK' && keys.has('KeyK')) {
      pending.shotReleased = true;
    }
    keys.delete(code);
  };

  const onPointerMove = (event) => {
    updateAimCursor(canvas, event.clientX, event.clientY, pointer);
    pointer.hasMoved = true;
    callbacks.onPointerHover?.(pointer.x, pointer.y);
  };

  const onPointerDown = (event) => {
    updateAimCursor(canvas, event.clientX, event.clientY, pointer);
    pointer.hasMoved = true;
    canvas.focus({ preventScroll: true });

    if (event.button === 0) {
      if (callbacks.onCanvasClick?.(pointer.x, pointer.y)) {
        return;
      }
      pointer.leftDown = true;
      pending.passPressed = true;
    } else if (event.button === 2) {
      pointer.rightDown = true;
    }
  };

  const onPointerUp = (event) => {
    if (event.button === 0) {
      pointer.leftDown = false;
    } else if (event.button === 2) {
      if (pointer.rightDown) pending.shotReleased = true;
      pointer.rightDown = false;
    }
  };

  const onContextMenu = (event) => {
    event.preventDefault();
  };

  const onBlur = () => {
    keys.clear();
    pointer.leftDown = false;
    pointer.rightDown = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    pointer,
    readPlayerIntent() {
      let moveX = 0;
      let moveY = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

      const intent = {
        moveX,
        moveY,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        pressHold: keys.has('Space'),
        passPressed: pending.passPressed,
        shotCharging: pointer.rightDown || keys.has('KeyK'),
        shotReleased: pending.shotReleased,
        tacklePressed: pending.tacklePressed,
        aimX: pointer.x,
        aimY: pointer.y,
        pointerMoved: pointer.hasMoved,
      };
      pending.passPressed = false;
      pending.shotReleased = false;
      pending.tacklePressed = false;
      return intent;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
