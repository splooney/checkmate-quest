const W=require('../src/world.js');let bad=0;const err=m=>{bad++;console.log('ERR',m)};
for(const[id,m] of Object.entries(W.MAPS)){const w=m.rows[0].length;
 m.rows.forEach((r,i)=>{if(r.length!==w)err(`${id} row ${i} len ${r.length}!=${w}`);for(const c of r)if(!W.LEGEND[c])err(`${id} bad char ${c}`)});
 const npos=(m.npcs||[]).map(n=>n.after||n);const solid0=(x,y)=>x<0||y<0||y>=m.rows.length||x>=w||W.LEGEND[m.rows[y][x]][1]||(m.objs||[]).some(o=>o.x===x&&o.y===y);const solid=(x,y)=>solid0(x,y)||npos.some(n=>n.x===x&&n.y===y);
 const chk=(what,x,y)=>{if(solid0(x,y))err(`${id}: ${what} at ${x},${y} on solid '${(m.rows[y]||'')[x]}'`)};
 for(const n of m.npcs||[]){chk('npc '+n.id,n.x,n.y);if(n.after)chk('after '+n.id,n.after.x,n.after.y)}
 for(const wp of m.warps){chk('warp',wp.x,wp.y);const t=W.MAPS[wp.to];if(!t){err('no map '+wp.to);continue}
   const tw=t.rows[0].length;const tc=t.rows[wp.ty]&&t.rows[wp.ty][wp.tx];if(!tc||W.LEGEND[tc][1])err(`${id}->${wp.to} lands on solid ${wp.tx},${wp.ty}`);
   if(t.warps.some(q=>q.x===wp.tx&&q.y===wp.ty))err(`${id}->${wp.to} lands on a warp`)}
 // reachability from first warp target into this map
 const ent=[];for(const[oid,o] of Object.entries(W.MAPS))for(const wp of o.warps)if(wp.to===id)ent.push([wp.tx,wp.ty]);
 if(id===W.START.map)ent.push([W.START.x,W.START.y]);
 const seen=new Set(ent.map(p=>p+''));const q=[...ent];while(q.length){const[x,y]=q.pop();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=nx+','+ny;if(!seen.has(k)&&!solid(nx,ny)){seen.add(k);q.push([nx,ny])}}}
 const reach=(x,y)=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>seen.has((x+dx)+','+(y+dy)))||seen.has(x+','+y);
 for(const n of m.npcs||[])if(!reach(n.x,n.y))err(`${id}: npc ${n.id} unreachable`);
 for(const o of m.objs||[])if(!reach(o.x,o.y))err(`${id}: obj ${o.type} unreachable`);
 for(const wp of m.warps)if(!seen.has(wp.x+','+wp.y))err(`${id}: warp to ${wp.to} unreachable`);
}
console.log(bad?bad+' errors':'world OK');
