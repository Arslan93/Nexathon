const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

test('risk gateway forwards exact query/status, and an unavailable backend never becomes demo data',async t=>{
  const received=[];
  const backend=http.createServer(async(req,res)=>{
    received.push(req.url);
    let body='';for await(const chunk of req)body+=chunk;
    res.setHeader('Content-Type','application/json');
    if(req.url.includes('horizon=15')){res.statusCode=422;return res.end(JSON.stringify({error:'Unsupported horizon'}));}
    res.end(JSON.stringify({fixture:true,path:req.url,method:req.method,body:body ? JSON.parse(body) : null}));
  });
  await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve));
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'jal-risk-gateway-'));
  const child=spawn(process.execPath,['server.cjs'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:'0',JAL_DATA_DIR:temp,RISK_API_URL:`http://127.0.0.1:${backend.address().port}`}});
  t.after(()=>{child.kill();backend.closeAllConnections();backend.close();fs.rmSync(temp,{recursive:true,force:true});});
  const base=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Gateway startup timed out')),5000);
    child.stdout.on('data',data=>{const match=String(data).match(/http:\/\/localhost:\d+/);if(match){clearTimeout(timeout);resolve(match[0]);}});
    child.on('error',reject);
  });
  for(const route of ['/api/segments?horizon=90&mode=demo','/api/segments/osm-12-34-56?horizon=60&mode=live','/api/risk/health']){
    const response=await fetch(base+route);
    assert.equal(response.status,200);
    assert.equal((await response.json()).path,route.replace('/api/risk/health','/api/health'));
  }
  const invalid=await fetch(base+'/api/segments?horizon=15');
  assert.equal(invalid.status,422);assert.equal((await invalid.json()).error,'Unsupported horizon');
  for(const [method,route] of [['POST','/api/risk/routes'],['PATCH','/api/risk/segments/osm-12-34-56/status']]){
    const body={revision:'fixture-c0',status:'closed',horizon:90};
    const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,200);
    const data=await response.json();assert.equal(data.method,method);assert.deepEqual(data.body,body);assert.equal(data.path,route.replace('/api/risk/','/api/'));
    assert.equal((await fetch(base+route,{method,headers:{Origin:'https://untrusted.example'},body:'{}'})).status,403);
  }
  assert.equal((await fetch(base+'/api/risk/routes',{method:'POST',body:'{broken'})).status,400);
  backend.closeAllConnections();await new Promise(resolve=>backend.close(resolve));
  const unavailable=await fetch(base+'/api/segments?horizon=90');
  assert.equal(unavailable.status,503);
  const body=await unavailable.json();assert.match(body.error,/backend is unavailable/);assert.equal(body.features,undefined);
  const unavailableRoute=await fetch(base+'/api/risk/routes',{method:'POST',body:'{}'});
  assert.equal(unavailableRoute.status,503);assert.equal((await unavailableRoute.json()).routes,undefined);
  assert.deepEqual(await(await fetch(base+'/api/state')).json(),{reports:[]});
});
