import {readFileSync,existsSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
const statusNames={starting:'Запуск',planning:'Разбор требований',running:'Работа с заданием',rethinking:'Поиск другого пути',review:'Проверка черновика',verifying:'Сверка с требованиями',confirming:'Итоговая проверка',revising:'Исправление результата',checking:'Проверка риска',question:'Нужно ваше решение',captcha:'Проверка сайта в Chrome',waiting_site:'Загрузка или проверка страницы',model_retry:'Повтор запроса',waiting_model:'Ожидание Qwen',paused:'На паузе',completed:'Выполнение подтверждено',failed:'Ошибка',incomplete:'Есть незавершённая работа',dialog_error:'Ошибка окна macOS',input_error:'Задание недоступно'}
const actions={click:'Qwen нажимает кнопку',wait:'Qwen ждёт изменения страницы',attachment:'Загрузка вложения сайта',accept:'Qwen приняла файл',reject:'Qwen отклонила файл',inspect:'Qwen проверит страницу',retry:'Qwen повторит загрузку',defer:'Qwen отложила файл',hint:'Рассмотрена подсказка пользователя',open:'Открытие страницы',search:'Поиск в интернете',follow:'Переход по ссылке',read:'Чтение текста страницы',links:'Просмотр ссылок',sources:'Сверка с сохранёнными источниками',draft:'Проверка черновика',write:'Дополнен черновик',replace:'Исправлен ответ',clear:'Переработка черновика',task:'Повторное чтение условий',replan:'Пересмотр плана',plan:'Составление списка требований',rethink:'Смена подхода',infer:'Проверка предположения',done:'Ответ передан на проверку',verify:'Сверка с требованиями',confirm:'Подтверждение результата',revise:'Возврат на доработку',download:'Сохранение файла',files:'Проверка файлов',sensitive:'Проверка разрешений'}
const reasons={file_page:'вместо файла страница',file_type:'формат не поддерживается',file_size:'размер или неполный файл',file_access:'ограничен доступ',file_timeout:'истекло время',file_dns:'нет адреса хоста',file_connection:'нет соединения',file_tls:'ошибка сертификата',file_missing:'файл не найден',file_storage:'нет доступа к диску',duplicate:'дубликат',challenge:'проверка сайта',protected:'ограничение безопасности',navigation:'ошибка перехода',link:'нет такой ссылки'}
const safe=s=>String(s||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,90)
const load=(file,fallback='')=>{try{return readFileSync(file,'utf8')}catch{return fallback}}
export function visible(root){return load(join(root,'view.mode'))==='show'}
export function show(root,on){
  mkdirSync(root,{recursive:true,mode:0o700})
  const name=join(root,'view.mode')
  const tmp=name+'.'+process.pid
  writeFileSync(tmp,on?'show':'hide',{mode:0o600,flag:'wx'})
  renameSync(tmp,name)
}
export async function watch(root,running){
  show(root,true)
  const lock=join(root,'monitor.pid')
  const previous=Number(load(lock))
  if(previous>1)try{process.kill(previous,0);console.log('Окно наблюдения уже запущено.');return}catch{}
  writeFileSync(lock,String(process.pid),{mode:0o600})
  let snapshot=''
  process.once('exit',()=>{if(Number(load(lock))===process.pid)writeFileSync(lock,'0')})
  const quit=()=>{show(root,false);process.exit(0)}
  process.once('SIGINT',quit)
  process.once('SIGHUP',quit)
  if(process.stdin.isTTY){
    process.stdin.setRawMode(true)
    process.stdin.on('data',x=>{if(['q','Q','й','Й','\u0003'].includes(String(x)))quit()})
  }
  while(visible(root)){
    const active=running()
    let state
    try{state=JSON.parse(load(join(root,'status.json'),'{}'))}catch{state={}}
    const log=load(join(root,'progress.jsonl')).trim().split('\n').slice(-10).flatMap(line=>{try{return [JSON.parse(line)]}catch{return []}})
    const last=log.at(-1)
    const rows=log.map(row=>{
      const time=new Date(row.time).toLocaleTimeString('ru-RU',{hour12:false})
      const label=actions[row.action]||statusNames[row.status]||'Обработка'
      return '  '+time+'   '+String(Number(row.step)).padStart(4)+'   '+safe(label)+(row.error?'  ·  '+safe(reasons[row.error]||'не удалось'):'')
    })
    const status=(!active&&!['completed','incomplete','failed'].includes(state.status))?'Нет активного запуска':statusNames[state.status]||'Ожидание'
    const view=['','  QWEN  /  Локальный агент','',
      '  '+safe(status)+'     ·     Шаг '+Number(state.step||0),
      '  Источников '+Number(last?.sources||0)+'     Правок '+Number(last?.changes||0)+'     Файлов '+Number(last?.files||0),
      '  Сверено частей задания  '+Number(last?.checks||0)+' / '+Number(last?.criteria||0),
      '','  Время      Шаг    Последние действия',...rows,'',
      active?'  Q — скрыть окно Chrome и закрыть монитор. Агент продолжит работу.':'  Запустите Start.command для продолжения.',
      '  Пока Qwen обрабатывает текст, страница может не меняться.',''].join('\n')
    if(snapshot!==view){
      console.log('\x1b[2J\x1b[H'+view)
      snapshot=view
    }
    if(['completed','incomplete','paused','failed','dialog_error','input_error'].includes(state.status)&&!active) break
    await delay(800)
  }
  process.stdin.pause()
}
export function syncWindow(root,browser,getPage) {
  let current,updating=false
  const update=async()=>{
    const next=visible(root)
    if(updating||next===current) return
    updating=true
    try {
      await browser.setVisible(next,getPage())
      current=next
    }catch{}finally{updating=false}
  }
  void update()
  const timer=setInterval(update,800)
  timer.unref()
  return ()=>clearInterval(timer)
}
