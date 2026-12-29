import './src/recorder'; // first, so background GPS updates work even when no screen is open
import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
