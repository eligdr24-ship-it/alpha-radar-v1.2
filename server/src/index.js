import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import api from './routes/api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 10000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(morgan('tiny'));
app.use('/api', api);

const publicDir = path.join(__dirname, '../public');
app.use(express.static(publicDir));
app.get(/.*/, (req,res)=>res.sendFile(path.join(publicDir, 'index.html')));

app.listen(PORT, ()=>console.log(`Alpha Radar running on port ${PORT}`));
