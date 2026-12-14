// Linked world-path authoring. Drawing floats never replace untouched source.
import {midpointSegment, normalizeScene} from './geometry.mjs';

export const MAX_JSON = 4 * 1024 * 1024;

export function compactDocument(value, maxBytes = MAX_JSON) {
  const raw = JSON.stringify(value);
  if (new TextEncoder().encode(raw).length > maxBytes) {
    throw new Error('Document exceeds the 4 MiB JSON import limit. Reduce the scene or outline detail');
  }
  return raw;
}

function normalizeDraft(value) {
  const next = normalizeScene(value);
  compactDocument(next); // Editing must leave a source that can still be saved.
  return next;
}

export const pathRows = scene => scene.nodes.map(n => ({id:n.id, keyframes:structuredClone(n.keyframes), ...(n.controls ? {controls:structuredClone(n.controls)} : {})}));
export function handles(scene) {
  return scene.nodes.flatMap((n,node) => [
    ...n.keyframes.map((p,index) => ({node,kind:'keyframe',index,part:0,label:`${n.id} · keyframe ${index+1} · t=${p[0]}`,x:p[1],y:p[2]})),
    ...(n.controls ?? []).flatMap((p,index) => [0,1].map(part => ({node,kind:'control',index,part,label:`${n.id} · segment ${index+1} · control ${part+1}`,x:p[part*2],y:p[part*2+1]})))
  ]);
}
function fraction(n,d=1n) { let a=n<0n?-n:n,b=d; while(b)[a,b]=[b,a%b]; n/=a;d/=a;return d===1n?String(n):`${n}/${d}`; }
export function nudge(value,steps) { const [n,d='1']=value.split('/');return fraction(BigInt(n)*20n+BigInt(steps)*BigInt(d),BigInt(d)*20n); }
export function snapped(value) { if(!Number.isFinite(value)||Math.abs(value)>10000)throw Error('Point exceeds the supported world range');return fraction(BigInt(Math.round(value*20)),20n); }
export function setPoint(scene,handle,x,y) {
  const next=structuredClone(scene), node=next.nodes[handle.node];
  if (!node || !handles(scene).some(h=>h.node===handle.node&&h.kind===handle.kind&&h.index===handle.index&&h.part===handle.part)) throw Error('Select an existing endpoint or control');
  const row=handle.kind==='keyframe'?node.keyframes[handle.index]:node.controls[handle.index], at=handle.kind==='keyframe'?1:handle.part*2;
  row[at]=x;row[at+1]=y;return normalizeDraft(next);
}
export function splitSegment(scene, nodeIndex, segment) {
  const next = structuredClone(scene), node = next.nodes[nodeIndex];
  if (!node || !Number.isInteger(nodeIndex)) throw Error('Choose an existing path');
  if (node.keyframes.length >= 16) throw Error('This path already has 16 keyframes');
  const {keyframe, controls} = midpointSegment(node, segment);
  node.keyframes.splice(segment + 1, 0, keyframe);
  if (controls) node.controls.splice(segment, 1, ...controls);
  return normalizeDraft(next);
}

export function createPathDraft(source) {
  let scene=normalizeDraft(source), past=[], future=[];
  const snapshot=()=>pathRows(scene);
  function restore(from, to) {
    if (!from.length) return false;
    const next = structuredClone(scene);
    from.at(-1).forEach((row, i) => {
      next.nodes[i].keyframes = row.keyframes;
      if (row.controls) next.nodes[i].controls = row.controls;
    });
    const checked = normalizeDraft(next);
    to.push(snapshot());
    from.pop();
    scene = checked;
    return true;
  }
  function remember(rows) {
    past.push(rows);
    if (past.length > 50) past.shift();
    future = [];
  }
  function commit(next, history = true) {
    // Point and split operations already validated their complete next scene.
    if (history) {
      const before = snapshot();
      if (JSON.stringify(before) !== JSON.stringify(pathRows(next))) remember(before);
    }
    scene = next;
  }
  return {
    get: () => structuredClone(scene),
    paths: () => ({nodes:snapshot()}),
    replace(next, {history = true} = {}) { commit(normalizeDraft(next), history); },
    move(handle, x, y, history = true) { commit(setPoint(scene, handle, x, y), history); },
    split(node, segment) { commit(splitSegment(scene, node, segment)); },
    checkpoint(rows) { if (JSON.stringify(rows) !== JSON.stringify(snapshot())) remember(rows); },
    undo() { return restore(past, future); },
    redo() { return restore(future, past); },
    get canUndo(){return !!past.length;},get canRedo(){return !!future.length;}
  };
}

// Optional DOM adapter. Separate SVG means layout camera/aspect cannot move handles.
export function createAuthoring(doc,{number,onDraft,onDirty}) {
  const stage=doc.getElementById('author-stage');if(!stage)return null;
  const ids=['insert-point','segment-note','point','point-x','point-y','point-apply','point-cancel','path-undo','path-redo','author-mode','author-status','author-fit'];
  const el=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
  let draft=null,selected=0,blocked=false,pending=false,drag=null,box=null;
  const ns='http://www.w3.org/2000/svg';
  const status=t=>{el['author-status'].textContent=t;};
  function point(){return draft?handles(draft.paths())[selected]:null;}
  function syncFields(){const h=point();el['point-x'].value=h?.x??'';el['point-y'].value=h?.y??'';}
  function choices(){const hs=handles(draft.paths());selected=Math.min(selected,hs.length-1);el.point.replaceChildren();hs.forEach((h,i)=>{const o=doc.createElement('option');o.value=String(i);o.textContent=h.label;el.point.appendChild(o);});el.point.value=String(selected);}
  function availability() {
    const locked = blocked || !draft;
    const editable = !locked && el['author-mode'].checked;
    const busy = pending || !!drag;
    el.point.disabled = locked;
    for (const id of ['point-x','point-y','point-apply']) el[id].disabled = !editable || !!drag;
    el['author-fit'].disabled = locked || busy;
    el['path-undo'].disabled = locked || busy || !draft.canUndo;
    el['path-redo'].disabled = locked || busy || !draft.canRedo;
    el['insert-point'].disabled = !editable || busy || draft.paths().nodes[point().node].keyframes.length >= 16;
  }
  function segmentFor(node, handle) {
    // Controls belong to their own segment. A terminal knot uses the last one.
    return Math.min(handle.index, node.keyframes.length - 2);
  }
  function previewSplit(node, handle, unit) {
    const segment = segmentFor(node, handle);
    const button = el['insert-point'], note = el['segment-note'];
    if (node.keyframes.length === 16) {
      button.disabled = true;
      button.textContent = 'Insert keyframe';
      note.textContent = `${node.id} has reached the 16-keyframe limit.`;
      return;
    }
    const [time, x, y] = midpointSegment(node, segment).keyframe;
    button.textContent = `Insert keyframe at ${time} s`;
    note.textContent = `Halfway through ${node.id} segment ${segment + 1}. Motion and timing stay the same.`;
    if (button.disabled) return;
    const cx = number(x), cy = -number(y), r = 1.5 * unit;
    svg('path', {class: 'midpoint', 'aria-hidden': 'true',
      d: `M ${cx} ${cy-r} l ${r} ${r} l ${-r} ${r} l ${-r} ${-r} Z`});
  }
  el['insert-point'].addEventListener('click', () => {
    if (!draft || blocked || pending || drag || !el['author-mode'].checked) return;
    const before = draft.paths(), handle = handles(before)[selected];
    const segment = segmentFor(before.nodes[handle.node], handle);
    try {
      draft.split(handle.node, segment);
      const next = draft.paths();
      selected = handles(next).findIndex(h =>
        h.node === handle.node && h.kind === 'keyframe' && h.index === segment + 1);
      choices();
      const time = next.nodes[handle.node].keyframes[segment + 1][0];
      changed(`Keyframe inserted at ${time} s. The trajectory is unchanged.`);
      el.point.focus();
    } catch (error) {
      status(`Cannot insert a keyframe. ${error.message}. The path is unchanged.`);
    }
  });
  function svg(tag,attrs,parent=stage){const n=doc.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));parent.appendChild(n);return n;}
  function fit(){if(!draft)return;const hs=handles(draft.paths()),xs=hs.map(h=>number(h.x)),ys=hs.map(h=>number(h.y));const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);const pad=Math.max(1,(maxX-minX)/8,(maxY-minY)/8);box=[minX-pad,-maxY-pad,Math.max(2,maxX-minX+2*pad),Math.max(2,maxY-minY+2*pad)];}
  function draw(){stage.replaceChildren();if(!draft||!box)return;stage.setAttribute('viewBox',box.join(' '));
    const scene=draft.paths(), hs=handles(scene),unit=Math.max(box[2],box[3])/90;
    svg('line',{x1:box[0],x2:box[0]+box[2],y1:0,y2:0,class:'author-axis'});svg('line',{x1:0,x2:0,y1:box[1],y2:box[1]+box[3],class:'author-axis'});
    // Paint the selected trajectory last. In the crossing example Alpha
    // and Beta traverse precisely the same arch in opposite directions.
    const current = hs[selected];
    const order = scene.nodes.map((_, i) => i).filter(i => i !== current.node);
    order.push(current.node);
    for (const i of order) {
      const node = scene.nodes[i], active = i === current.node;
      const xy = row => `${number(row[1])} ${-number(row[2])}`;
      let d = `M ${xy(node.keyframes[0])}`;
      node.keyframes.slice(1).forEach((end, j) => {
        const c = node.controls?.[j];
        d += c ? ` C ${number(c[0])} ${-number(c[1])} ${number(c[2])} ${-number(c[3])} ${xy(end)}` : ` L ${xy(end)}`;
        if (active && c) {
          for (const [point, at] of [[node.keyframes[j],0],[end,2]]) {
            svg('line', {x1:number(point[1]), y1:-number(point[2]),
              x2:number(c[at]), y2:-number(c[at+1]), class:'construction'});
          }
        }
      });
      svg('path', {d, fill:'none', 'data-track':node.id,
        class:`author-curve series-${i%4}${active ? ' active-track' : ''}`});
    }
    previewSplit(scene.nodes[current.node], current, unit);
    hs.forEach((h,i) => {
      const center = {cx:number(h.x), cy:-number(h.y)};
      svg('circle', {...center, r:unit*(i===selected?1.5:1), 'aria-hidden':'true',
        class:`point-marker ${h.kind} ${i===selected?'selected':''}`});
      const circle=svg('circle', {...center, r:unit*2, class:`handle ${h.kind}`, tabindex:'0',
        role:'button', 'aria-pressed':i===selected, 'aria-label':h.label+`, x=${h.x}, y=${h.y}`});
      const hit = () => current.x === h.x && current.y === h.y ? selected : i;
      circle.addEventListener('pointerdown',event=>{
        if(!el['author-mode'].checked || blocked || pending || drag) return;
        event.preventDefault();
        select(hit());
        drag = {id: event.pointerId, scene: draft.get(), rows: pathRows(draft.get())};
        availability();
        stage.focus?.();
        stage.setPointerCapture?.(event.pointerId);
        onDirty('Pointer edit in progress. Release to commit or Escape to cancel.');
        status('Dragging on the 1/20 grid. Escape cancels.');
      });
      circle.addEventListener('keydown', event => moveByKey(event, i));
      circle.addEventListener('click',()=>{if(!blocked&&!pending&&!drag)select(hit());});
    });
    // A coincident path drawn later must never conceal the selected handle.
    svg('circle', {cx:number(current.x), cy:-number(current.y), r:unit*1.7,
      class:'selection-ring', 'aria-hidden':'true'});
    sizeTargets();
  }
  function sizeTargets() {
    const scale = stage.getScreenCTM?.()?.a;
    if (scale > 0) {
      // Keep a 26 CSS pixel input target even as the world view changes.
      for (const hit of stage.querySelectorAll('.handle')) hit.setAttribute('r', String(13 / scale));
    }
  }
  if (globalThis.ResizeObserver) new ResizeObserver(sizeTargets).observe(stage);
  function moveByKey(event, index) {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(event.key)) return;
    event.preventDefault();
    if (blocked || pending || drag || !draft) return;
    select(index);
    if (event.key.startsWith('Arrow') && el['author-mode'].checked) {
      const p = point();
      const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const dy = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown');
      try {
        draft.move(p, dx ? nudge(p.x,dx) : p.x, dy ? nudge(p.y,dy) : p.y);
        changed('Moved one 1/20 world-unit step.');
      } catch (error) {
        status(`Cannot move this point. ${error.message}. The path is unchanged.`);
      }
    }
    stage.querySelectorAll?.('.handle')[index]?.focus();
  }
  stage.addEventListener('keydown', event => {
    if (event.target === stage) moveByKey(event, selected);
  });
  function select(i) {
    if (!draft) return;
    selected = i;
    el.point.value = String(i);
    syncFields();
    availability();
    draw();
  }
  function changed(message){syncFields();availability();draw();onDraft(draft.get());status(message+' Draft needs compilation.');}
  function cancel(){if(drag){draft.replace(drag.scene,{history:false});const id=drag.id;drag=null;if(stage.hasPointerCapture?.(id))stage.releasePointerCapture(id);onDraft(draft.get());}pending=false;syncFields();availability();draw();status('Uncommitted point edit cancelled.');}
  function commitDrag(event){if(!drag||drag.id!==event.pointerId)return;const rows=drag.rows;drag=null;draft.checkpoint(rows);changed('Drag committed.');}
  stage.addEventListener('pointermove',event=>{if(!drag||blocked||event.pointerId!==drag.id)return;try{const p=stage.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const ctm=stage.getScreenCTM();if(!ctm)throw Error('Editor transform unavailable');const q=p.matrixTransform(ctm.inverse());draft.move(point(),snapped(q.x),snapped(-q.y),false);changed('Dragging on 1/20 grid.');}catch(error){status(error.message+'; release or Escape to cancel.');}});
  stage.addEventListener('pointerup',commitDrag);stage.addEventListener('pointercancel',cancel);stage.addEventListener('lostpointercapture',()=>{if(drag)cancel();});
  stage.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();cancel();}});
  el.point.addEventListener('change',()=>{if(blocked||pending||drag){el.point.value=String(selected);status('Apply or cancel the pending point edit first.');return;}select(Number(el.point.value));});
  for(const id of ['point-x','point-y'])el[id].addEventListener('input',()=>{pending=true;onDirty('Coordinate fields are pending. Apply or cancel before compiling.');availability();});
  el['point-apply'].addEventListener('click',()=>{if(!draft||blocked||drag||!el['author-mode'].checked)return;try{draft.move(point(),el['point-x'].value.trim(),el['point-y'].value.trim());pending=false;changed('Exact coordinates applied.');}catch(e){status('Point refused: '+e.message+'; correct the fields or cancel.');}});
  for(const id of ['point-x','point-y'])el[id].addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();cancel();}if(e.key==='Enter'){e.preventDefault();el['point-apply'].click();}});
  el['point-cancel'].addEventListener('click',cancel);
  for (const [id, method] of [['path-undo','undo'],['path-redo','redo']]) {
    el[id].addEventListener('click', () => {
      if (!draft || blocked || pending || drag) return;
      try {
        if (draft[method]()) {
          choices();
          changed(method === 'undo' ? 'Undid path edit.' : 'Redid path edit.');
        }
      } catch (error) {
        status(`Cannot ${method}. ${error.message}. The draft is unchanged.`);
      }
    });
  }
  el['author-fit'].addEventListener('click',()=>{if(!drag&&!pending&&!blocked){fit();draw();status('World view fitted explicitly; coordinates unchanged.');}});
  el['author-mode'].addEventListener('change',()=>{if(drag)cancel();availability();draw();status(el['author-mode'].checked?'Path authoring enabled. This deliberately changes source motion.':'Path authoring off.');});
  return {
    load(scene,reset=false){if(reset||!draft){draft=createPathDraft(scene);selected=0;fit();}else draft.replace(scene,{history:false});blocked=false;pending=false;drag=null;choices();syncFields();availability();draw();},
    block(){blocked=true;availability();status('Source JSON has pending text. Apply JSON or discard it before a visual edit.');},
    unblock(){blocked=false;availability();status('JSON draft discarded. Visual draft retained.');},
    get:()=>draft?.get(), hasPending:()=>pending||!!drag,
    adopt(scene,message='JSON paths applied.'){if(pending||drag)throw Error('Apply or cancel the pending point edit first');draft.replace(scene);blocked=false;choices();changed(message);},
    verified(){status('Current source paths are compiled.');},
    cancel, getState:()=>({selected:point(),pending,blocked,dragging:!!drag,viewBox:box?.slice(),scene:draft?.get()})
  };
}
