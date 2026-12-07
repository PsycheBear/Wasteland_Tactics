/** DOM star-up flourish used when a campaign unit upgrades in place. */
export function playStarUp(uid, stars) {
  if (!uid) return;
  setTimeout(() => {
    const el = document.querySelector(`[data-unit-uid="${uid}"]`);
    if (!el) return;
    const tier = stars >= 3 ? 3 : 2;
    const cls = `wt-starup-${tier}`;
    el.classList.add(cls);

    const cleanup = [];
    const spawn = (className, styles) => {
      const node = document.createElement('div');
      node.className = className;
      if (styles) Object.assign(node.style, styles);
      el.appendChild(node);
      cleanup.push(node);
      return node;
    };

    spawn('wt-starup-ring');
    spawn('wt-starup-ring wt-starup-ring-2');

    const sparkleCount = tier === 3 ? 14 : 8;
    const sparkleDist = tier === 3 ? 110 : 70;
    for (let i = 0; i < sparkleCount; i++) {
      const angle = (i / sparkleCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = sparkleDist + (Math.random() - 0.5) * 30;
      spawn('wt-starup-sparkle', {
        '--sx': `${Math.cos(angle) * dist}px`,
        '--sy': `${Math.sin(angle) * dist}px`,
        animationDelay: `${Math.random() * 0.15}s`,
      });
    }

    if (tier === 3) {
      spawn('wt-starup-pillar');
      const flash = document.createElement('div');
      flash.className = 'wt-starup-screen-flash';
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 1200);
    }

    const lifetime = tier === 3 ? 1500 : 1100;
    setTimeout(() => {
      el.classList.remove(cls);
      cleanup.forEach(n => n.remove());
    }, lifetime);
  }, 50);
}
