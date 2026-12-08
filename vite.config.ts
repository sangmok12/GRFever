import {defineConfig} from 'vite';
import handler from './server/gr-proxy.js';
export default defineConfig({
 plugins:[{name:'local-gr-api',configureServer(server){server.middlewares.use('/api/gr',(req,res)=>{void handler(req,res)})}}],
 server:{host:'0.0.0.0',port:3000,allowedHosts:['.preview.chatgpt.site','localhost']},
});
