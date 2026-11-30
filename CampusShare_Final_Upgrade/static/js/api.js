// FINAL CAMPUS UPGRADE
window.apiCall = async function(endpoint, options={}) {
  try { const res=await fetch((window.CAMPUS_API_BASE||'')+endpoint,options); return await res.json(); }
  catch(e) { return {success:false,message:'Server unavailable. No changes saved.'}; }
};
