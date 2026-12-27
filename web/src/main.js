import { lang, tr } from './i18n.js';
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

document.documentElement.lang = lang;
document.title = tr('Log explorer');
mount(App, { target: document.getElementById('app') });
