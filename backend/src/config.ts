import {config} from 'dotenv';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Aceita .env na raiz (Docker / configuração partilhada) e em backend/ (execução manual).
// Variáveis já definidas pelo ambiente têm sempre prioridade.
const here=dirname(fileURLToPath(import.meta.url));
config({path:resolve(here,'../../.env'),quiet:true});
config({quiet:true});
