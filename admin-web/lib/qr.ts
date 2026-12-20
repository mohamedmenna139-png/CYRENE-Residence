// QR Model 2, version 3-L, byte mode, mask 0. One RS block (55 data + 15 EC).
// The payload is the existing server invite ID, not a new or third-party code.
export function inviteMatrix(payload:string):boolean[][]{
 const bytes=new TextEncoder().encode(payload);if(bytes.length>53)throw Error('QR payload too long');
 const bits:number[]=[];const add=(n:number,len:number)=>{for(let i=len-1;i>=0;i--)bits.push(n>>i&1);};
 add(4,4);add(bytes.length,8);for(const b of bytes)add(b,8);add(0,Math.min(4,440-bits.length));while(bits.length%8)bits.push(0);
 const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));for(let i=0;data.length<55;i++)data.push(i%2?17:236);
 const mul=(a:number,b:number)=>{let r=0;while(b){if(b&1)r^=a;a<<=1;if(a&256)a^=285;b>>=1;}return r;};
 let gen=[1],root=1;for(let i=0;i<15;i++){const next=Array(gen.length+1).fill(0);gen.forEach((v,j)=>{next[j]^=v;next[j+1]^=mul(v,root);});gen=next;root=mul(root,2);}
 const work=[...data,...Array(15).fill(0)];for(let i=0;i<55;i++){const lead=work[i];gen.forEach((g,j)=>work[i+j]^=mul(g,lead));}
 const code=[...data,...work.slice(55)].flatMap(b=>Array.from({length:8},(_,i)=>b>>(7-i)&1));
 const size=29,m=Array.from({length:size},()=>Array<number>(size).fill(-1));
 const set=(x:number,y:number,v:number)=>{if(x>=0&&x<size&&y>=0&&y<size)m[y][x]=v;};
 const finder=(x:number,y:number)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(x+dx,y+dy,d===4||d===2?0:1);}};
 finder(3,3);finder(size-4,3);finder(3,size-4);
 for(let i=8;i<size-8;i++){set(6,i,1-i%2);set(i,6,1-i%2);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(22+x,22+y,Math.max(Math.abs(x),Math.abs(y))===1?0:1);
 const fmt=0x77c4;const fb=(i:number)=>fmt>>i&1;
 for(let i=0;i<=5;i++)set(8,i,fb(i));set(8,7,fb(6));set(8,8,fb(7));set(7,8,fb(8));for(let i=9;i<15;i++)set(14-i,8,fb(i));
 for(let i=0;i<8;i++)set(size-1-i,8,fb(i));for(let i=8;i<15;i++)set(8,size-15+i,fb(i));set(8,size-8,1);
 let pos=0,up=true;for(let right=size-1;right>=1;right-=2){if(right===6)right--;for(let i=0;i<size;i++){const y=up?size-1-i:i;for(let j=0;j<2;j++){const x=right-j;if(m[y][x]!==-1)continue;set(x,y,(code[pos++]??0)^((x+y)%2===0?1:0));}}up=!up;}
 return m.map(r=>r.map(v=>v===1));
}
