document.querySelector('#version').textContent=chrome.runtime.getManifest().version
const statusBox=document.querySelector('#status')
document.querySelector('#run').onclick=async()=>{
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if(!tab.url?.startsWith('https://'))throw Error()
  await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',files:['panel.js']})
  statusBox.textContent='已启用，请查看页面右上角的快照按钮。'
 }catch{statusBox.textContent='请在可运行扩展的 HTTPS 角色页使用。'}
}
document.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const u=new URL(document.querySelector('input').value)
 if(u.protocol!=='https:'||u.username||u.password){statusBox.textContent='请填写 HTTPS 链接';return}
 chrome.tabs.create({url:u.href})
}
