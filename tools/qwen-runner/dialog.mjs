import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {categories} from './policy.mjs'

// Fixed UI. No model-generated commands, instructions, questions, URLs or password fields.
const dialog = `
ObjC.import("Foundation")
function run() {
  const input=$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile
  const question=ObjC.unwrap($.NSString.alloc.initWithDataEncoding(input,$.NSUTF8StringEncoding))
  const app=Application.currentApplication()
  app.includeStandardAdditions=true
  app.activate()
  try {
    app.displayDialog(question,{withTitle:"Qwen · чувствительное действие",
      buttons:["Пауза","Продолжить без действия"],defaultButton:"Продолжить без действия",cancelButton:"Пауза"})
    return "continue"
  } catch(e) {
    if(e.errorNumber===-128) return "pause"
    throw e
  }
}`
export async function ask(pending) {
  if(!Object.hasOwn(categories,pending?.kind)) throw Error('decision')
  const child=spawn('/usr/bin/osascript',['-l','JavaScript','-e',dialog],{stdio:['pipe','pipe','ignore']})
  const closeOnExit=()=>{if(child.exitCode===null) child.kill('SIGTERM')}
  process.once('exit',closeOnExit)
  child.once('close',()=>process.off('exit',closeOnExit))
  let answer=''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',s=>answer+=s)
  child.stdin.on('error',()=>{})
  child.stdin.end(categories[pending.kind]+'.\n\nQwen считает этот шаг необходимым. Харнес заблокировал его. Можно продолжить поиск безопасного решения или сохранить задачу на паузе. Ни одна кнопка не разрешает выполнение этого действия.')
  const [code]=await once(child,'close')
  if(code!==0) throw Error('dialog')
  return answer.trim()
}
