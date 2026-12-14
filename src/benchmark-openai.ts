import {createOpenAIProvider,type OpenAIConfig,type FetchTransport} from './openai.ts';
import {parseMetadata,type Metadata} from './benchmark.ts';
import type {ObservedProvider} from './benchmark-runner.ts';

// One observer per trial. Read a response clone for reported usage only; never retain headers,
// keys, raw response bodies or exception text. This adds measured local parsing overhead.
export const observedOpenAI=(config:OpenAIConfig,transport:FetchTransport=fetch):ObservedProvider=>{
  let metadata:Metadata|null=null;
  const observed:FetchTransport=async(url,init)=>{
    const response=await transport(url,init);
    try{metadata=parseMetadata(await response.clone().json());}catch{metadata=null;}
    return response;
  };
  return {provider:createOpenAIProvider(config,observed),metadata:()=>metadata};
};
