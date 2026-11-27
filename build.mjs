import {build} from 'esbuild'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const result=await build({entryPoints:[fileURLToPath(new URL('./client-source.jsx',import.meta.url))],bundle:true,format:'cjs',platform:'browser',target:['es2022'],external:['react','react-dom','react/jsx-runtime'],write:false,legalComments:'none'})
await writeFile(new URL('./client.js',import.meta.url),`// Built from client-source.jsx; native DSH client module.\nwindow.__ModuleLoader__.load({id:'dsh-editline',factory:(require)=>{var module={exports:{}};var exports=module.exports;\n${result.outputFiles[0].text}\nreturn module.exports;}});\n`)
