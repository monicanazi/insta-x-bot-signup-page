const axios = require('axios');

const token = 'IGQWRZAc2NXcGoxTmxJeGFjc2NqTG5PR0tUMmtBbGd6VHd1VFFBZAkFndHhjbzM4VEY2TUotMkZATVFl5X2NZAeVN5RlBZDN5RlBMc1hrX3pMakpLNUV4MmFBbHdiTWpfWl9EeEpoSEctQkQ5QTlNT19iaU95cld0NFptOVJWOFZAZAM3R0TURzenRRa1BtdFh5MWlNZAFEZ';

async function test() {
  try {
    const res = await axios.get(`https://graph.instagram.com/v21.0/me?access_token=${token}&fields=id,username,name`);
    console.log("Graph Instagram /me:", res.data);
  } catch (e) {
    console.log("Graph Instagram /me failed:", e.response?.data || e.message);
  }

  try {
    const res2 = await axios.get(`https://graph.facebook.com/v21.0/me?access_token=${token}&fields=id,name`);
    console.log("Graph Facebook /me:", res2.data);
  } catch (e) {
    console.log("Graph Facebook /me failed:", e.response?.data || e.message);
  }
}

test();
