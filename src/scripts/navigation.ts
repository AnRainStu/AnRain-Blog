import './meteor-field';
import {mountWorkbench,mountContact} from './workbench.js';
import {mountHome} from './home-experience';

const unmountHome=mountHome();
mountWorkbench();
mountContact();

const support=document.querySelector<HTMLDialogElement>('#support');
const openSupport=()=>support?.showModal();
document.querySelectorAll('.support').forEach(button=>button.addEventListener('click',openSupport));
if(location.hash==='#support')openSupport();

const meter=document.querySelector('#power-meter');
if(meter){
  Promise.all([import('react-dom/client'),import('react'),import('../components/molecules/PowerMeter')])
    .then(([{hydrateRoot},{createElement},{default:PowerMeter}])=>{
      if(meter.isConnected)hydrateRoot(meter,createElement(PowerMeter,{path:location.pathname}));
    })
    .catch(()=>{});
}

window.addEventListener('pagehide',()=>unmountHome(),{once:true});
