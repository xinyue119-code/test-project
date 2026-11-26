// 就活ノート 设置：和衣帽间共用同一个 Firebase 项目、同一个账号
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyC79kynXY6JbaLIaDzdXq9HWsiLbXm35cU",
  authDomain: "dongyang303-f377d.firebaseapp.com",
  projectId: "dongyang303-f377d",
  storageBucket: "dongyang303-f377d.firebasestorage.app",
  messagingSenderId: "508776532029",
  appId: "1:508776532029:web:f8ad2f1e4736f7802f4254"
};
// 只有这个账号能打开（数据存在 sk_jobs 集合）
window.OWNER_EMAIL = "yangxinyue119@gmail.com";
// Googleカレンダー取り込み用の OAuth クライアントID（Google Cloud で作ったもの）。空なら連携ボタンは設定待ちの表示になる
window.GOOGLE_CLIENT_ID = "";
