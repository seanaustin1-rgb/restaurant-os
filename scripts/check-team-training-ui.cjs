const fs=require('fs'),path=require('path'),{build}=require('esbuild');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const root=process.cwd(),stub=path.join(require('os').tmpdir(),'team-training-ui-actions.js');
fs.writeFileSync(stub,`export async function trainingAction(f){window.__sent=Object.fromEntries(f);if(window.__offline)throw new TypeError('Failed to fetch');if(f.get('op')==='extract')return {text:'# Imported service lesson\\nRead the label.'};return {error:'Saved for UI check'};} export async function importQuizText(){return {questions:[{prompt:'Grain?',options:['Corn','Rice'],answerIndex:null}]};} export async function markWrittenRead(){return {}} export async function takeQuiz(){return {result:{score:100,passed:true,results:[{correct:true,explanation:'Corn'}]}}}`);
async function bundle(component,props){
 const imports={LessonEditor:'lesson-editor',ModuleEditor:'module-editor',QuizEditor:'quiz-editor',LessonContent:'lesson-content'};
 const code=(await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{${component}}from './src/app/team/training/${imports[component]}';createRoot(document.getElementById('app')).render(<${component} {...${JSON.stringify(props)}}/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'test-actions',setup(b){b.onResolve({filter:/^\.\/actions$/},()=>({path:stub}));}}]})).outputFiles[0].text;
 return code;
}
(async()=>{
 const browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 let code;await page.route('**/*',r=>r.fulfill({contentType:r.request().url().endsWith('app.js')?'text/javascript':'text/html',body:r.request().url().endsWith('app.js')?code:'<meta name="viewport" content="width=device-width"><div id="app"></div><script src="/app.js"></script>'}));
 const open=async(c,p)=>{code=await bundle(c,p);await page.goto('http://localhost:4788/');};
 await open('LessonEditor',{restaurantId:'a'});
 await page.getByLabel('Title',{exact:true}).fill('Service');
 await page.getByLabel('Takeaway',{exact:true}).fill('Read the label');
 await page.getByLabel('Import Word, PDF or text').setInputFiles({name:'service.txt',mimeType:'text/plain',buffer:Buffer.from('Read the label')});
 await page.getByLabel('Lesson text · Markdown supported').waitFor();
 await page.waitForFunction(()=>document.querySelector('textarea[name=body]').value.includes('Imported'));
 await page.getByLabel("Module only").check();
 await page.getByRole('button',{name:'Save lesson draft'}).click();
 await page.getByRole('alert').waitFor();let sent=await page.evaluate(()=>window.__sent);
 if(sent.title!=='Service'||!sent.body.includes('Imported')||!('moduleOnly'in sent))throw Error('Lesson form');
 await page.evaluate(()=>{window.__offline=true;});await page.getByRole('button',{name:'Save lesson draft'}).click();
 await page.getByText('We lost the connection').waitFor();
 if(!await page.getByRole('button',{name:'Save lesson draft'}).isEnabled()||!(await page.getByLabel('Lesson text').inputValue()).includes('Imported'))throw Error('Lost connection');
 console.log('Phone dropped connection keeps the lesson and lets it be saved again');
 console.log('Phone lesson import, text review and draft payload passed');
 await open('ModuleEditor',{restaurantId:'a',lessons:[{id:'a',title:'First lesson',status:'PUBLISHED'},{id:'b',title:'Second lesson',status:'PUBLISHED'}]});
 await page.getByLabel('Module name').fill('Service');
 await page.getByLabel('Add a lesson').selectOption('b');await page.getByLabel('Add a lesson').selectOption('a');
 await page.getByRole('button',{name:'Move up',exact:true}).nth(1).click();
 await page.getByLabel('Manager must observe a demonstration').first().check();
 await page.getByRole('button',{name:'Save module',exact:true}).click();await page.getByRole('alert').waitFor();sent=await page.evaluate(()=>window.__sent);
 const items=JSON.parse(sent.items);if(items[0].lessonId!=='a'||!items[0].requiresDemo)throw Error('Module reorder');
 console.log('Phone module ordering and demonstration requirement passed');
 await open('QuizEditor',{restaurantId:'a',id:'lesson',updatedAt:new Date().toISOString(),initial:[{prompt:'Grain?',options:['Corn','Rice'],answerIndex:null}],passMark:80});
 await page.getByText('Mark the correct answer before publishing.').waitFor();
 await page.getByLabel('Correct answer A').check();await page.getByRole('button',{name:'Save quiz draft'}).click();await page.getByRole('alert').waitFor();sent=await page.evaluate(()=>window.__sent);
 if(JSON.parse(sent.questions)[0].answerIndex!==0)throw Error('Quiz editor');
 console.log('Phone missing-answer prompt and reviewed quiz payload passed');
 await open('LessonContent',{restaurantId:'a',id:'lesson',version:1,body:'# Service\nRead the label.',questions:[{id:'q',prompt:'Grain?',options:['Corn','Rice']}],passMark:80});
 await page.getByRole('button',{name:"I've read this"}).click();await page.getByText('Reading recorded').waitFor();
 await page.getByLabel('Corn',{exact:true}).check();await page.getByRole('button',{name:'Submit answers'}).click();await page.getByText('100% · Passed').waitFor();
 await open('LessonContent',{restaurantId:'a',id:'lesson',version:1,body:'Read the label.',questions:[{id:'q',prompt:'Grain?',options:['Corn','Rice']}],passMark:80,alreadyRead:true,passedScore:90});
 await page.getByText('Reading recorded').waitFor();await page.getByText('You passed with 90%').waitFor();
 console.log('Phone staff reading and quiz result passed; backend authorization tested separately');
 }finally{await browser.close();fs.unlinkSync(stub);}
})().catch(e=>{console.error(e.message);process.exitCode=1});

