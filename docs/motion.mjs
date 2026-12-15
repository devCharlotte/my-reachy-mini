export function createMotion(robot, still) {
  const pose = {x: 0, y: 0, vx: 0, vy: 0};
  let target = null;
  let wander = {x: 0, y: 0};
  let nextWander = 0;
  let talking = false;

  function frame(time) {
    const face = robot.querySelector('#gaze');
    if (face) {
      if (time > nextWander) {
        wander = {x: (Math.random() - .5) * .5, y: (Math.random() - .5) * .3};
        nextWander = time + 2500 + Math.random() * 5000;
      }
      const goal = target || (robot.classList.contains('listening') ? {x: -.1, y: .25} : wander);
      pose.vx = pose.vx * .8 + (goal.x - pose.x) * .045;
      pose.vy = pose.vy * .8 + (goal.y - pose.y) * .045;
      pose.x += pose.vx;
      pose.y += pose.vy;
      const breath = Math.sin(time / 1500) * .5;
      const nod = talking ? Math.sin(time / 210) * .9 : 0;
      face.style.transform = 'translate(' + (pose.x * 5).toFixed(2) + 'px,' + (pose.y * 2 + breath).toFixed(2) + 'px) rotate(' + (pose.x * 3 + nod).toFixed(2) + 'deg)';
    }
    requestAnimationFrame(frame);
  }

  if (!still && typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
  return {
    look(point) {
      target = point && {
        x: Math.max(-1, Math.min(1, (.5 - point.x) * 3)),
        y: Math.max(-1, Math.min(1, (point.y - .35) * 3))
      };
    },
    talk(on) {
      talking = on;
      robot.classList.toggle('speaking', on);
    }
  };
}
