import React from 'react';
import {createRoot} from 'react-dom/client';
import MapModule from './modules/map/MapModule';
import './resources/styles/_index.scss';

createRoot(document.getElementById('root')).render(<MapModule />);

window.addEventListener("hashchange", () => location.reload());
