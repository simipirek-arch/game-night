// Tiny DOM helpers. The set* functions cache the last value so they are safe to call every frame.

export function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

export function button(cls, label, onClick) {
  const node = el('button', `btn ${cls}`, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

export function setText(node, value) {
  const text = String(value);
  if (node._text !== text) {
    node._text = text;
    node.textContent = text;
  }
}

export function setShown(node, shown) {
  if (node._shown !== shown) {
    node._shown = shown;
    node.hidden = !shown;
  }
}

export function setClass(node, name, on) {
  const key = `_c_${name}`;
  if (node[key] !== on) {
    node[key] = on;
    node.classList.toggle(name, on);
  }
}

export function setTransform(node, value) {
  if (node._transform !== value) {
    node._transform = value;
    node.style.transform = value;
  }
}

export function setVar(node, name, value) {
  const key = `_v_${name}`;
  const str = String(value);
  if (node[key] !== str) {
    node[key] = str;
    node.style.setProperty(name, str);
  }
}

/** Restarts a CSS animation by toggling its class. */
export function replay(node, cls) {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
}
