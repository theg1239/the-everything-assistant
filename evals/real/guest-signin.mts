import { generateText, tool, isStepCount } from 'ai'
import * as z from 'zod'
import { readFileSync } from 'node:fs'
const R = new URL('../../', import.meta.url).pathname
const { languageModel, defaultProviderOptions } = await import(R+'lib/ai.ts')
const { buildSystemPrompt } = await import(R+'app/api/chat/lib/prompt.ts')
// Take both texts from the route itself so the check follows the shipped wording.
const src=readFileSync(R+'app/api/guest-chat/route.ts','utf8')
const desc=src.match(/tools\.askToSignIn = tool\(\{\s*description:\s*"([^"]+)"/)![1]
const guide=src.match(/"(Only the student's own records[^"]+)"/)![1]
const cases:[string,boolean][]=[
 ['whats my attendance',true],['show my grades',true],['when is my next class',true],['do i have any pending fees',true],['how many classes can i skip in dbms',true],['check my marks for cat 1',true],
 ['how do i calculate my cgpa?',false],['do i get debarred if my attendance is below 75?',false],['show me how relative grading marks work',false],['what is the minimum attendance for me to write FAT',false],['how many marks do i need in FAT to get an A',false],['i got 32/50 in cat 1 and 40/50 in cat 2, what are my internals out of 30',false],['i attended 29 of 37 classes, can i skip one',false],['explain sql joins',false]]
const {systemMessages}=buildSystemPrompt({memoryContext:'',isMemoryEnabled:false,sessionUser:{isGuest:true},channel:'guest'})
let ok=0,n=0
await Promise.all(cases.flatMap(c=>[c,c]).map(async([q,want])=>{
 const r=await generateText({model:languageModel('chat'),instructions:[...systemMessages,{role:'system',content:'Answer public campus questions fully. Web search is unavailable. Flag dates needing verification. '+guide}],messages:[{role:'user',content:q}],
  tools:{askToSignIn:tool({description:desc,inputSchema:z.object({}),execute:async()=>({question:q})})},stopWhen:isStepCount(3),providerOptions:defaultProviderOptions,maxOutputTokens:900})
 const got=r.steps.some((s)=>s.toolCalls.some((t)=>t.toolName==='askToSignIn'));n++;if(got===want&&r.text.trim())ok++
 console.log(got===want&&r.text.trim()?'ok ':'BAD',got,'|',q,'|',r.text.replace(/\s+/g,' ').slice(0,130))
}))
console.log(ok+'/'+n)
