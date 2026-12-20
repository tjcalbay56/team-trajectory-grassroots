}catch(e){
 console.error("LOGIN ERROR:",e);
 setError(e.code || e.message || "Login failed.");
}
