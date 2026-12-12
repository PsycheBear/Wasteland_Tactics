import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js';

// Separate from the actor map. The mascot has a floor position but never owns a cell.
export function createTacticianMotion(element, camera, canvas) {
  const home = new Vector3(5.95, .18, 3.3);
  const position = home.clone();
  const goal = home.clone();
  const identity = Matrix.Identity();
  let facing = 1;
  return {
    move(point) {
      if (!point) return;
      goal.set(point.x, home.y, point.z);
    },
    dock() {
      goal.copyFrom(home);
      facing = 1;
    },
    draw(delta, reduced, inspecting) {
      if (!element) return;
      const distance = Vector3.Distance(position, goal);
      if (distance > .001 && delta > 0) {
        const right = camera.getDirection(Vector3.Right());
        const horizontal = Vector3.Dot(goal.subtract(position), right);
        if (Math.abs(horizontal) > .05) facing = Math.sign(horizontal);
        const fraction = reduced ? 1 : Math.min(1, delta * 10 / distance);
        Vector3.LerpToRef(position, goal, fraction, position);
        if (fraction === 1 && goal.equals(home)) facing = 1;
      }
      const { clientWidth: width, clientHeight: height } = canvas;
      const screen = Vector3.Project(position, identity, camera.getTransformationMatrix(), camera.viewport.toGlobal(width, height));
      const hide = inspecting || screen.y > height || screen.y < 0 || screen.x < 0 || screen.x > width;
      element.style.visibility = hide ? 'hidden' : 'visible';
      if (hide) return;
      element.style.transform = `translate3d(${screen.x.toFixed(1)}px,${screen.y.toFixed(1)}px,0)`;
      element.style.setProperty('--facing', facing);
      element.style.setProperty('--bot-size', Math.min(96, Math.max(32, width * .90 / (camera.orthoRight - camera.orthoLeft))) + 'px');
    },
  };
}
