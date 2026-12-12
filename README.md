# 李文 · leawn 设计作品集

静态网站，发布目录为 `dist/`。无需安装依赖或配置环境变量。运行 `python3 -m http.server 8000 --directory dist` 后打开 http://localhost:8000/ 。

## 页面请求与认证

1. 浏览器请求 [首页](dist/index.html)，随后加载样式、交互脚本、字体和图片。[tech-text.js](dist/tech-text.js#L27) 的 fetch 用于读取图片。
2. [作品卡片](dist/index.html#L129) 通过相对链接打开 [五个详情页](dist/works/)，由浏览器直接请求 HTML。页面没有登录检查或受保护的业务接口。
3. [联系方式](dist/index.html#L250) 使用 mailto 和 tel 调用设备应用。发布前请确认邮箱和手机号码可向目标受众展示。

应用没有账号系统、认证中间件或会话服务。前端不收集密码，不签发、存储或刷新登录令牌。[lanyard.js](dist/lanyard.js#L956) 中的 imageToken 是图片加载计数器，用于忽略过期结果。

仓库权限由 GitHub 管理，网站访问权限由托管平台配置。迁移静态文件不会复制原平台访问策略。请勿在静态文件中写入部署凭据。
