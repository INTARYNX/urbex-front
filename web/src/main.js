import { lang } from './i18n.js';
import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

document.documentElement.lang = lang;
document.title = 'URBEX';
mount(App, { target: document.getElementById('app') });
