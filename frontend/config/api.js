const DEV_API = "http://192.168.1.138:3000";
const PROD_API = "https://api.tarafis.com";

const API_BASE = __DEV__ ? DEV_API : PROD_API;

export default API_BASE;