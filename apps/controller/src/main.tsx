import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';

const contenedor = document.getElementById('root');
if (!contenedor) throw new Error('Falta el contenedor #root');

createRoot(contenedor).render(<App />);
