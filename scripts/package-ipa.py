import hashlib, json, os, pathlib, plistlib, shutil, subprocess
root = pathlib.Path(__file__).resolve().parent.parent
config = json.loads((root / 'app.json').read_text(encoding='utf-8-sig'))['expo']
apps = list((root / 'build/Build/Products/Release-iphoneos').glob('*.app'))
assert len(apps) == 1, f'Expected one iPhoneOS app, found {len(apps)}'
app = apps[0]
with (app / 'Info.plist').open('rb') as f: info = plistlib.load(f)
assert info['CFBundleIdentifier'] == config['ios']['bundleIdentifier'], 'Bundle ID mismatch'
assert info['CFBundleShortVersionString'] == config['version'], 'Version mismatch'
assert str(info['CFBundleVersion']) == config['ios']['buildNumber'], 'Build number mismatch'
assert info['DTPlatformName'] == 'iphoneos', 'Simulator app cannot be packaged'
assert (app / 'main.jsbundle').is_file(), 'Missing embedded Release JS bundle'
assert not (app / 'embedded.mobileprovision').exists(), 'Unexpected provisioning profile'
assert subprocess.run(['codesign','--verify',str(app)],capture_output=True).returncode != 0, 'Unexpected signed app'
artifacts = root / 'artifacts'
artifacts.mkdir(exist_ok=True)
staging = root / 'build/ipa-stage'
assert not staging.exists(), 'Unexpected existing staging directory'
(staging / 'Payload').mkdir(parents=True)
shutil.copytree(app, staging / 'Payload' / app.name, symlinks=True)
ipa = artifacts / f"EnglishReader-{config['version']}-unsigned.ipa"
subprocess.run(['ditto','-c','-k','--keepParent','Payload',str(ipa)],cwd=staging,check=True)
digest = hashlib.sha256(ipa.read_bytes()).hexdigest()
(artifacts / (ipa.name + '.sha256')).write_text(f'{digest}  {ipa.name}\n')
metadata = {'version':info['CFBundleShortVersionString'],'build':info['CFBundleVersion'],'bundleId':info['CFBundleIdentifier'],'sha256':digest,'signed':False,'gitCommit':os.environ.get('GITHUB_SHA'),'runId':os.environ.get('GITHUB_RUN_ID')}
(artifacts / 'build-info.json').write_text(json.dumps(metadata,indent=2))
print(json.dumps(metadata,indent=2))
