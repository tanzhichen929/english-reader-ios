import json,pathlib,subprocess,time,sys
root=pathlib.Path(__file__).resolve().parent.parent
bundle=json.loads((root/'app.json').read_text())['expo']['ios']['bundleIdentifier']
def run(*args):return subprocess.check_output(args,text=True).strip()
devices=json.loads(run('xcrun','simctl','list','devices','available','--json'))['devices']
phone=next(d for group in devices.values() for d in group if d['name'].startswith('iPhone'))
udid=phone['udid']
if phone['state']!='Booted':subprocess.run(['xcrun','simctl','boot',udid],check=True)
subprocess.run(['xcrun','simctl','bootstatus',udid,'-b'],check=True)
app=next((root/'build-sim/Build/Products/Release-iphonesimulator').glob('*.app'))
subprocess.run(['xcrun','simctl','install',udid,str(app)],check=True)
subprocess.run(['xcrun','simctl','launch',udid,bundle],check=True)
container=pathlib.Path(run('xcrun','simctl','get_app_container',udid,bundle,'data'))
result={'state':'timeout','error':'No simulator result received'}
for _ in range(150):
 for manifest in (container/'Library').rglob('manifest.json'):
  try:
   value=json.loads(manifest.read_text()).get('reader.smoke')
   if value:result=json.loads(value)
  except (ValueError,OSError):pass
 if result.get('state') in ('passed','failed'):break
 time.sleep(1)
(root/'artifacts').mkdir(exist_ok=True)
(root/'artifacts/simulator-smoke.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
subprocess.run(['xcrun','simctl','io',udid,'screenshot',str(root/'artifacts/simulator.png')])
print(json.dumps(result,ensure_ascii=False))
if result.get('state')!='passed':sys.exit(1)
