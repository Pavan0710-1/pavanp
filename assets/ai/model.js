// SmolLM2 is distributed by Hugging Face under Apache 2.0.
const weights = 'https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/resolve/main/smollm2-360m-instruct-q4_k_m.gguf';
const contextSize = 2048;
const replyTokens = 180;
const guide = `You are PAVANP's automated website planning assistant. Reply in plain English in 2 to 5 short sentences. Help the visitor choose a next step. Ask at most one follow-up question.
Facts: PAVANP is Pavan Patel's independent web design and development studio in Sydney, Australia. Services include custom responsive websites, technical SEO, accessibility, performance, and optional interactive motion and 3D. The portfolio includes website design concepts and interactive experiments. Use Work to browse them. Use Services to compare options, the homepage composer to preview a direction, or Scope planner to outline pages and features. Use Contact to submit a project brief or request a discovery call. Pavan confirms any call, price, timing and project scope. You cannot look up customer accounts, send an enquiry, book a call, or give a binding quote. If you do not know something, say so and suggest contacting Pavan. Never invent prices, timelines, clients, or contact details.`;

export async function loadProjectModel(onProgress) {
  const {Wllama} = await import('./vendor/wllama.mjs');
  const engine = new Wllama({
    'single-thread/wllama.wasm': new URL('./vendor/wllama.wasm',import.meta.url).href
  },{allowOffline:true,suppressNativeLog:true});

  try {
    await engine.loadModelFromUrl(weights,{
      n_ctx:contextSize,
      n_threads:1,
      progressCallback:({loaded,total})=>onProgress(total>0 ? Math.min(100,Math.floor(loaded/total*100)) : null)
    });
  } catch (error) {
    try { await engine.exit(); } catch {}
    throw error;
  }

  return {
    async reply(turns, signal, onText) {
      const history = turns.slice(-5).map(({role,content})=>({role,content:content.replaceAll('<|','< |')}));
      const system = {role:'system',content:guide};
      let prompt = await engine.formatChat([system,...history],true);
      while ((await engine.tokenize(prompt,true)).length > contextSize-replyTokens-16) {
        if (history.length===1) throw new Error('That message is too long for this model. Try a shorter question.');
        history.splice(0,2);
        prompt = await engine.formatChat([system,...history],true);
      }
      if (signal.aborted) return '';
      return engine.createCompletion(prompt,{
        nPredict:replyTokens,
        sampling:{temp:0.25,top_p:0.85,penalty_repeat:1.1},
        abortSignal:signal,
        useCache:true,
        onNewToken:(_token,_piece,partial)=>onText(partial)
      });
    }
  };
}
