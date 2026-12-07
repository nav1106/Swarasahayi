import { it } from 'vitest'
import { translate } from '../src/lib/translate.js'
const cases=[['ml','en','എനിക്ക് മീൻ വേണം'],['en','ml','How much is this fish?'],['en','hi','Where is the bus stand?'],['ml','hi','നിങ്ങൾക്ക് എന്ത് വേണം?'],['hi','ml','आपको क्या चाहिए?']]
it('live', async () => {
  for (const [f,t,x] of cases){ try{ const r=await translate(x,f,t,{}); console.log(f,t,'OK',JSON.stringify(r)) }catch(e){ console.log(f,t,'ERR',e.code,e.message) } }
}, 60000)
