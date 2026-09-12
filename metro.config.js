const {getDefaultConfig}=require('expo/metro-config');
const fs=require('node:fs');
const path=require('node:path');
const config=getDefaultConfig(__dirname);
const modules=fs.realpathSync(path.join(__dirname,'node_modules'));
// Windows development keeps heavy dependencies on D: through a junction.
if (!modules.startsWith(__dirname + path.sep)) {
  config.watchFolders=[...(config.watchFolders || []),modules];
  config.resolver.nodeModulesPaths=[path.join(__dirname,'node_modules'),modules];
}
module.exports=config;
