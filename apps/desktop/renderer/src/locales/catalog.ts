// Bundled UI translations. Keys are source Chinese, {n} values are never translated.
export const catalog: Record<string, readonly [string,string]> = {
 "搜索相册名称…":["Search album names…","アルバム名を検索…"],
 "搜索子相册名称…":["Search subalbum names…","子アルバム名を検索…"],
 "搜索文件名…":["Search filenames…","ファイル名を検索…"],
 "尝试更换文件名。":["Try another filename.","別のファイル名で検索してください。"],
 "恢复已移除的媒体":["Restore removed media","除外したメディアを復元"],
 "本批次有 {0} 项曾从图库移除。要从原位置重新添加吗？":["{0} items were removed from the library. Add them back from their original locations?","ライブラリから除外した項目が {0} 件あります。元の場所から再追加しますか？"],
 "原位恢复只重新建立索引。原文件保留在原处，之前移除的标签和相册归属需要重新设置。":["Restoring rebuilds the index. Files stay in their original locations. Removed tags and album memberships must be added again.","復元ではインデックスを再作成します。ファイルは元の場所に残ります。削除されたタグやアルバムへの登録は再設定が必要です。"],
 "跳过已移除项":["Skip removed items","除外した項目をスキップ"],
 "原位恢复":["Restore in place","元の場所から復元"],
 "正在处理已移除的媒体…":["Processing removed media…","除外したメディアを処理しています…"],
 "已从原位置恢复 {0} 项媒体":["Restored {0} items from their original locations","{0} 件を元の場所から復元しました"],
 "已恢复 {0} 项，{1} 项未恢复。请检查原文件及图库目录是否可用。":["Restored {0} items. Could not restore {1}. Check that the source files and library folders are available.","{0} 件を復元しました。{1} 件は復元できませんでした。元のファイルとライブラリフォルダーを確認してください。"],
 "原文件会留在磁盘上，扫描会跳过这些文件。要恢复时，请手动导入原文件并选择「原位恢复」。":["The files stay on disk and scans skip them. Import the original files and choose Restore in place to add them back.","元のファイルはディスクに残り、スキャンではスキップされます。復元するには、元のファイルをインポートして「元の場所から復元」を選択してください。"],
 "正在原位恢复，请等待完成":["Restoring files. Wait for it to finish.","ファイルを復元しています。完了までお待ちください。"],
 "本次导入没有待恢复的媒体":["This import has no media to restore.","今回のインポートに復元対象はありません。"],
 "请先处理本批次中曾从图库移除的媒体":["Review the previously removed media before importing.","インポートの前に、除外したメディアを確認してください。"],
 "原文件已移走或不在已启用的图库目录内":["The source file was moved or is outside an enabled library folder.","元のファイルが移動したか、有効なライブラリフォルダーの外にあります。"],
 "使用 HTTPS 加密连接":["Use encrypted HTTPS connections", "HTTPS暗号化接続を使用"],
 "首次使用时，手机需要安装并信任本机证书。请先关闭服务再切换连接方式。":["On first use, install and trust this computer’s certificate on your phone. Stop the service before changing connection type.", "初回はスマートフォンにこのPCの証明書をインストールして信頼してください。接続方式を変更する前にサービスを停止してください。"],
 "手机 HTTPS 设置":["Phone HTTPS setup", "スマートフォンのHTTPS設定"],
 "在手机打开下方设置地址，下载证书并按指引安装。该 HTTP 地址仅提供公开证书与说明，不提供登录或图库。":["Open the setup address below on your phone, download the certificate and follow the instructions. This HTTP address serves only the public certificate and instructions, with no sign-in or library access.", "スマートフォンで下記の設定アドレスを開き、証明書をダウンロードして手順に従ってください。このHTTPアドレスでは公開証明書と説明のみ提供し、ログインやライブラリは扱いません。"],
 "CA 证书 SHA-256 指纹":["CA certificate SHA-256 fingerprint", "CA証明書のSHA-256指紋"],
 "信任前请核对手机与此处指纹一致。私钥仅保留在电脑上，不会随证书导出。":["Before trusting, check that the phone’s fingerprint matches this value. Private keys stay on the computer and are never exported with the certificate.", "信頼する前にスマートフォンの指紋がこの値と一致することを確認してください。秘密鍵はPCに保存され、証明書と一緒にエクスポートされません。"],
 "电脑 IP 变化后重新开启服务会更新服务证书，手机已信任的根证书继续使用。":["After the computer IP changes, restart the service to update its certificate. Your phone can keep trusting the same root certificate.", "PCのIP変更後にサービスを再開するとサーバー証明書が更新されます。スマートフォンでは同じルート証明書を引き続き信頼できます。"],
 "导出手机信任证书":["Export phone trust certificate", "スマートフォン用証明書をエクスポート"],
 "请先关闭局域网查看，再更改网络地址、端口或 HTTPS":["Stop LAN viewing before changing the address, port or HTTPS.", "アドレス、ポート、HTTPSを変更する前にLAN閲覧を停止してください。"],
 "请先开启 HTTPS 局域网查看":["Enable HTTPS LAN viewing first.", "先にHTTPSのLAN閲覧を有効にしてください。"],
 "无法保护或读取 HTTPS 私钥，请使用创建证书时的 Windows 账号":["Cannot protect or read the HTTPS private key. Use the Windows account that created it.", "HTTPS秘密鍵を保護または読み込めません。証明書を作成したWindowsアカウントを使用してください。"],
 "HTTPS 证书文件无效，请保留文件并检查证书设置":["Invalid HTTPS certificate file. Keep the file and check certificate settings.", "HTTPS証明書ファイルが無効です。ファイルを保持し、証明書設定を確認してください。"],
 "HTTPS 证书或私钥无法读取，请使用原 Windows 账号并检查证书文件":["Cannot read the HTTPS certificate or private key. Use the original Windows account and check the certificate file.", "HTTPS証明書または秘密鍵を読み込めません。元のWindowsアカウントで証明書ファイルを確認してください。"],
 "HTTPS 服务证书或私钥无效，请检查证书文件":["Invalid HTTPS server certificate or private key. Check certificate files.", "HTTPSサーバー証明書または秘密鍵が無効です。証明書ファイルを確認してください。"],
 "展开 {0}":["Expand {0}", "{0}を展開"],
 "收起 {0}":["Collapse {0}", "{0}を折りたたむ"],
 "任务历史":["Task history", "タスク履歴"],

 "本次选择会被记住，可在“常规 → 窗口与后台运行”中修改。":["Your choice will be saved. Change it under General → Window and background behavior.", "選択は保存され、「一般 → ウィンドウとバックグラウンド動作」で変更できます。"],
 "隐藏到系统托盘后，局域网查看和后台任务继续运行。退出软件会停止局域网服务。":["LAN viewing and background tasks keep running in the system tray. Quitting stops the LAN service.", "システムトレイに格納するとLAN閲覧とバックグラウンドタスクは継続します。終了するとLANサービスが停止します。"],
 "关闭窗口后如何运行？":["What should happen when you close the window?", "ウィンドウを閉じた後の動作を選択してください"],
 "关闭 Lumina":["Close Lumina", "Luminaを閉じる"],
  "点击右下角 Lumina 图标可恢复窗口；右键托盘图标可退出软件。退出后手机将无法连接。": ["Click the Lumina tray icon to restore the window, or right-click it to quit. Phones cannot connect after quitting.", "トレイのLuminaアイコンをクリックすると画面が戻ります。右クリックで終了できます。終了後はスマートフォンから接続できません。"],
  "退出软件": ["Quit Lumina", "Luminaを終了"],
  "隐藏到系统托盘": ["Hide to system tray", "システムトレイに格納"],
  "每次询问": ["Ask each time", "毎回確認する"],
  "点击窗口关闭按钮": ["When closing the window", "ウィンドウを閉じるとき"],
  "隐藏到系统托盘时保持局域网查看和后台任务运行，暂停界面轮询及媒体预览。": ["Keep LAN viewing and background tasks running in the system tray while pausing interface polling and media previews.", "システムトレイに格納するとLAN閲覧とバックグラウンドタスクを継続し、画面の定期更新とメディアプレビューを停止します。"],
  "窗口与后台运行": ["Window and background behavior", "ウィンドウとバックグラウンド動作"],
  "搜索子相册": ["Search subalbums","子アルバムを検索"],
  "搜索子相册名称或描述…": ["Search subalbum names or descriptions…","子アルバム名や説明を検索…"],
  "相册路径": [
    "Album path",
    "アルバムのパス"
  ],
  "前面的相册层级": [
    "Earlier album levels",
    "上位のアルバム階層"
  ],
  "智能相册": [
    "Smart album",
    "スマートアルバム"
  ],
  "相册": [
    "Albums",
    "アルバム"
  ],
  "暂无描述": [
    "No description",
    "説明なし"
  ],
  "{0} 个相册": [
    "{0} albums",
    "{0} アルバム"
  ],
  "返回": [
    "Back",
    "戻る"
  ],
  "管理排除项 ·": [
    "Manage exclusions ·",
    "除外項目の管理 ·"
  ],
  "相册更多操作": [
    "More album actions",
    "アルバムのその他の操作"
  ],
  "+新建文件夹": [
    "+ New folder",
    "+ 新規フォルダー"
  ],
  "+新建智能相册": [
    "+ New smart album",
    "+ 新規スマートアルバム"
  ],
  "当前管理标签": [
    "Managed tags",
    "管理対象タグ"
  ],
  "管理标签": [
    "Manage tags",
    "タグの管理"
  ],
  "同时满足": [
    "Match all",
    "すべてに一致"
  ],
  "满足任一": [
    "Match any",
    "いずれかに一致"
  ],
  "已删除标签": [
    "Deleted tag",
    "削除済みタグ"
  ],
  "暂无管理标签": [
    "No managed tags",
    "管理対象タグなし"
  ],
  "排除标签": [
    "Exclude tags",
    "除外タグ"
  ],
  "搜索相册": [
    "Search albums",
    "アルバムを検索"
  ],
  "搜索相册名称或描述…": [
    "Search album names or descriptions…",
    "アルバム名や説明を検索…"
  ],
  "下级相册 ·": [
    "Subalbums ·",
    "下位アルバム ·"
  ],
  "子相册": [
    "Subalbum",
    "下位アルバム"
  ],
  "相册搜索结果": [
    "Album search results",
    "アルバムの検索結果"
  ],
  "没有匹配的相册": [
    "No matching albums",
    "一致するアルバムがありません"
  ],
  "文件夹暂无相册，可在右上角新建。": [
    "This folder has no albums. Create one in the top right.",
    "このフォルダーにはアルバムがありません。右上から作成できます。"
  ],
  "相册文件夹": [
    "Album folder",
    "アルバムフォルダー"
  ],
  "智能": [
    "Smart",
    "スマート"
  ],
  "文件夹": [
    "Folder",
    "フォルダー"
  ],
  "相册操作 {0}": [
    "Actions for album {0}",
    "アルバム {0} の操作"
  ],
  "相册管理标签": [
    "Album tags",
    "アルバムのタグ"
  ],
  "排除 #": [
    "Exclude #",
    "除外 #"
  ],
  "{0} 个下级相册": [
    "{0} subalbums",
    "{0} 件の下位アルバム"
  ],
  "{0} 项": [
    "{0} items",
    "{0} 項目"
  ],
  "正在加载…": [
    "Loading…",
    "読み込み中…"
  ],
  "相册暂无媒体": [
    "This album has no media",
    "アルバムにメディアがありません"
  ],
  "编辑标签规则以匹配媒体。": [
    "Edit the tag rules to match media.",
    "タグのルールを編集してメディアを追加してください。"
  ],
  "在图库选择照片或视频后，点击“加入相册”。": [
    "Select photos or videos in the library, then click “Add to album”.",
    "ライブラリで写真や動画を選び、「アルバムに追加」をクリックしてください。"
  ],
  "删除相册": [
    "Delete album",
    "アルバムを削除"
  ],
  "删除「{0}」？{1}": [
    "Delete “{0}”? {1}",
    "「{0}」を削除しますか？{1}"
  ],
  "文件夹中的下级相册将保留并移到上一层。": [
    "Subalbums will be kept and moved up one level.",
    "下位アルバムは削除せず、1つ上の階層へ移動します。"
  ],
  "仅删除相册和引用，不删除照片与视频。": [
    "Only the album and its references will be deleted. Photos and videos will be kept.",
    "アルバムと参照のみを削除します。写真や動画は削除しません。"
  ],
  "相册操作": [
    "Album actions",
    "アルバムの操作"
  ],
  "导出相册": [
    "Export album",
    "アルバムをエクスポート"
  ],
  "编辑文件夹": [
    "Edit folder",
    "フォルダーを編集"
  ],
  "编辑相册": [
    "Edit album",
    "アルバムを編集"
  ],
  "删除文件夹": [
    "Delete folder",
    "フォルダーを削除"
  ],
  "目录相册 ·": [
    "Directory album ·",
    "ディレクトリアルバム ·"
  ],
  "新建智能相册": [
    "New smart album",
    "新規スマートアルバム"
  ],
  "新建相册": [
    "New album",
    "新規アルバム"
  ],
  "请输入相册名称": [
    "Enter an album name",
    "アルバム名を入力してください"
  ],
  "匹配结果已变化": [
    "Matching results have changed",
    "一致する結果が変更されました"
  ],
  "相册名称": [
    "Album name",
    "アルバム名"
  ],
  "所在文件夹": [
    "Parent folder",
    "親フォルダー"
  ],
  "相册所在文件夹": [
    "Album folder location",
    "アルバムの保存先フォルダー"
  ],
  "相册首页": [
    "All albums",
    "アルバム一覧"
  ],
  "相册描述": [
    "Album description",
    "アルバムの説明"
  ],
  "当前封面 ·": [
    "Current cover ·",
    "現在のカバー ·"
  ],
  "已指定": [
    "Custom",
    "指定済み"
  ],
  "自动 · 最新照片": [
    "Automatic · Latest photo",
    "自動 · 最新の写真"
  ],
  "当前封面": [
    "Current cover",
    "現在のカバー"
  ],
  "恢复默认封面": [
    "Reset cover",
    "カバーを既定に戻す"
  ],
  "设置封面": [
    "Set cover",
    "カバーを設定"
  ],
  "创建智能相册": [
    "Create smart album",
    "スマートアルバムを作成"
  ],
  "满足以下标签": [
    "Match these tags",
    "次のタグに一致"
  ],
  "标签关系": [
    "Tag matching",
    "タグの一致条件"
  ],
  "AND · 同时满足": [
    "AND · Match all",
    "AND · すべてに一致"
  ],
  "OR · 满足任一": [
    "OR · Match any",
    "OR · いずれかに一致"
  ],
  "· 已选择": [
    "· Selected",
    "· 選択済み"
  ],
  "个": [
    "items",
    "件"
  ],
  "另排除": [
    "Also excluding",
    "さらに除外"
  ],
  "项媒体": [
    "media items",
    "件のメディア"
  ],
  "清除媒体排除项": [
    "Clear media exclusions",
    "メディアの除外を解除"
  ],
  "规则实时匹配；选择父标签时包含全部后代标签的媒体。智能相册不能手动加入照片。": [
    "Rules match in real time. Parent tags include media with descendant tags. Media cannot be added manually to smart albums.",
    "ルールは随時反映されます。親タグには子孫タグのメディアも含まれます。スマートアルバムへ写真を手動追加することはできません。"
  ],
  "重新计算预览": [
    "Recalculate preview",
    "プレビューを再計算"
  ],
  "正在计算变更预览…": [
    "Calculating changes…",
    "変更を計算中…"
  ],
  "当前匹配 {0} 项": [
    "Currently matching {0} items",
    "現在 {0} 項目が一致"
  ],
  "请选择至少一个标签": [
    "Select at least one tag",
    "タグを1つ以上選択してください"
  ],
  "新增标签预计 +": [
    "Estimated tag additions +",
    "タグ追加予定 +"
  ],
  "项": [
    "items",
    "項目"
  ],
  "移除标签预计 −": [
    "Estimated tag removals −",
    "タグ削除予定 −"
  ],
  "当前封面不再符合新规则，保存后将回退到最新匹配照片。": [
    "The current cover no longer matches. Saving will use the latest matching photo.",
    "現在のカバーは新しい条件に一致しません。保存後は最新の一致する写真を使用します。"
  ],
  "规则改变后封面不再匹配时，会回退为最新匹配照片。": [
    "If the cover no longer matches the rules, the latest matching photo will be used.",
    "カバーが条件に一致しなくなった場合は、最新の一致する写真を使用します。"
  ],
  "普通相册": [
    "Regular album",
    "通常のアルバム"
  ],
  "普通相册标签": [
    "Regular album tags",
    "通常のアルバムのタグ"
  ],
  "相册标签": [
    "Album tags",
    "アルバムタグ"
  ],
  "为相册内所有媒体增加普通标签，目录标签由目录设置管理。": [
    "Add regular tags to all media in this album. Directory tags are managed in directory settings.",
    "アルバム内のすべてのメディアに通常タグを追加します。ディレクトリタグはディレクトリ設定で管理します。"
  ],
  "取消": [
    "Cancel",
    "キャンセル"
  ],
  "保存中…": [
    "Saving…",
    "保存中…"
  ],
  "保存": [
    "Save",
    "保存"
  ],
  "变更预览": [
    "Preview changes",
    "変更のプレビュー"
  ],
  "封面候选": [
    "Cover candidates",
    "カバーの候補"
  ],
  "设置封面 ·": [
    "Set cover ·",
    "カバーを設定 ·"
  ],
  "已选择媒体": [
    "Selected media",
    "選択したメディア"
  ],
  "搜索照片名称或日期…": [
    "Search photo names or dates…",
    "写真名や日付を検索…"
  ],
  "按拍摄时间 · 最新在前": [
    "Capture time · Newest first",
    "撮影日時 · 新しい順"
  ],
  "保存封面": [
    "Save cover",
    "カバーを保存"
  ],
  "新建文件夹": [
    "New folder",
    "新規フォルダー"
  ],
  "关闭": [
    "Close",
    "閉じる"
  ],
  "文件夹名称": [
    "Folder name",
    "フォルダー名"
  ],
  "所在位置": [
    "Location",
    "場所"
  ],
  "文件夹所在位置": [
    "Folder location",
    "フォルダーの場所"
  ],
  "用于组织相册，最多 5 级；不会创建或移动磁盘文件。": [
    "Organize albums in up to 5 levels. No folders or files will be created or moved on disk.",
    "最大5階層でアルバムを整理できます。ディスク上のフォルダーやファイルは作成・移動しません。"
  ],
  "动图预览加载失败": [
    "Failed to load animation preview",
    "アニメーションのプレビューを読み込めませんでした"
  ],
  "动图超过自动播放大小限制": [
    "Animation exceeds the autoplay size limit",
    "自動再生のサイズ上限を超えています"
  ],
  "动图内容不可用": [
    "Animation is unavailable",
    "アニメーションを利用できません"
  ],
  "当前环境不支持逐帧动图预览": [
    "Frame-by-frame animation preview is not supported in this environment",
    "この環境ではフレーム単位のアニメーション表示に対応していません"
  ],
  "当前动图格式不支持自动预览": [
    "Autoplay preview is not supported for this animation format",
    "この形式のアニメーションの自動プレビューには対応していません"
  ],
  "动图没有可播放的画面": [
    "This animation has no playable frames",
    "再生できるフレームがありません"
  ],
  "无法绘制动图预览": [
    "Unable to render animation preview",
    "アニメーションのプレビューを描画できません"
  ],
  "按文件时间": [
    "File time",
    "ファイル日時順"
  ],
  "按拍摄时间": [
    "Capture time",
    "撮影日時順"
  ],
  "按文件名": [
    "File name",
    "ファイル名順"
  ],
  "按文件大小": [
    "File size",
    "ファイルサイズ順"
  ],
  "无": [
    "None",
    "なし"
  ],
  "该目录已添加，请在目录设置中编辑": [
    "This directory has already been added. Edit it in directory settings.",
    "このディレクトリは追加済みです。ディレクトリ設定で編集してください。"
  ],
  "扫描完成，识别 {0} 项；跳过/失败明细见任务状态": [
    "Scan complete: {0} items recognized. See tasks for skipped or failed files.",
    "スキャン完了：{0} 項目を認識しました。スキップや失敗の詳細はタスクをご確認ください。"
  ],
  "#{0}（按名称搜索）": [
    "#{0} (search by name)",
    "#{0}（名前で検索）"
  ],
  "{0} · {1} 项": [
    "{0} · {1} items",
    "{0} · {1} 項目"
  ],
  "搜索{0}“{1}”的文件": [
    "Search files {0} “{1}”",
    "「{1}」を{0}ファイルを検索"
  ],
  "不包含": [
    "Does not contain",
    "含まない"
  ],
  "包含": [
    "Contains",
    "含む"
  ],
  "该目录暂无可编辑标签的已索引媒体": [
    "This directory has no indexed media whose tags can be edited",
    "このディレクトリにはタグを編集できる登録済みメディアがありません"
  ],
  "已加入相册": [
    "Added to album",
    "アルバムに追加しました"
  ],
  "请先创建相册": [
    "Create an album first",
    "先にアルバムを作成してください"
  ],
  "已隐藏；Windows 属性正在后台同步": [
    "Hidden; syncing Windows attributes in the background",
    "非表示にしました。Windows属性をバックグラウンドで同期中です"
  ],
  "已取消隐藏；Windows 属性正在后台同步": [
    "Unhidden; syncing Windows attributes in the background",
    "非表示を解除しました。Windows属性をバックグラウンドで同期中です"
  ],
  "已隐藏所选媒体": [
    "Selected media hidden",
    "選択したメディアを非表示にしました"
  ],
  "已取消隐藏": [
    "Unhidden",
    "非表示を解除しました"
  ],
  "{0} 项未能还原：{1}": [
    "Could not restore {0} items: {1}",
    "{0} 項目を復元できませんでした：{1}"
  ],
  "已撤销删除": [
    "Deletion undone",
    "削除を取り消しました"
  ],
  "已移出相册": [
    "Removed from album",
    "アルバムから外しました"
  ],
  "封面已设置": [
    "Cover set",
    "カバーを設定しました"
  ],
  "已恢复默认封面": [
    "Default cover restored",
    "カバーを既定に戻しました"
  ],
  "已加入排除项": [
    "Added to exclusions",
    "除外項目に追加しました"
  ],
  "已从相册移出，原文件保留": [
    "Removed from album. Original files kept.",
    "アルバムから外しました。元のファイルは保持しています"
  ],
  "已撤销，恢复 {0} 项相册关联": [
    "Undone. Restored {0} album references.",
    "取り消しました。{0} 件のアルバム参照を復元しました"
  ],
  "目录已停用": [
    "Directory disabled",
    "ディレクトリを無効にしました"
  ],
  "目录已启用": [
    "Directory enabled",
    "ディレクトリを有効にしました"
  ],
  "目录状态更新失败，请重试。": [
    "Failed to update directory status. Try again.",
    "ディレクトリの状態を更新できませんでした。再試行してください。"
  ],
  "移除目录“{0}”？该目录的媒体索引和相册引用会被删除，原文件不会被删除。": [
    "Remove directory “{0}”? Its media index and album references will be removed. Original files will be kept.",
    "ディレクトリ「{0}」を削除しますか？メディアの登録情報とアルバム参照は削除しますが、元のファイルは削除しません。"
  ],
  "目录已移除，清理 {0} 项索引，原文件未删除": [
    "Directory removed; {0} index entries cleared. Original files kept.",
    "ディレクトリを削除し、{0} 件の登録情報を消去しました。元のファイルは保持しています"
  ],
  "目录移除失败，请重试。": [
    "Failed to remove directory. Try again.",
    "ディレクトリを削除できませんでした。再試行してください。"
  ],
  "已复制；原文件可能保留 EXIF，清除 GPS 请使用脱敏导出": [
    "Copied. Originals may retain EXIF; use privacy export to remove GPS.",
    "コピーしました。元のファイルにはEXIFが残る場合があります。GPSの削除にはプライバシー保護エクスポートを使用してください"
  ],
  "复制失败，请检查系统剪贴板权限": [
    "Copy failed. Check clipboard permissions.",
    "コピーできませんでした。クリップボードへのアクセス権限を確認してください"
  ],
  "已复制": [
    "Copied",
    "コピーしました"
  ],
  "缩略图重试已加入后台队列": [
    "Thumbnail retry queued",
    "サムネイルの再生成をキューに追加しました"
  ],
  "缩略图任务已恢复": [
    "Thumbnail task resumed",
    "サムネイルのタスクを再開しました"
  ],
  "缩略图重试失败：{0}": [
    "Thumbnail retry failed: {0}",
    "サムネイルの再試行に失敗しました：{0}"
  ],
  "已完成 {0} 个任务的重试": [
    "Retried {0} tasks",
    "{0} 件のタスクを再試行しました"
  ],
  "缩略图": [
    "Thumbnail",
    "サムネイル"
  ],
  "目录扫描": [
    "Directory scan",
    "ディレクトリのスキャン"
  ],
  "等待中": [
    "Queued",
    "待機中"
  ],
  "处理中": [
    "Processing",
    "処理中"
  ],
  "已暂停": [
    "Paused",
    "一時停止中"
  ],
  "已完成": [
    "Completed",
    "完了"
  ],
  "失败": [
    "Failed",
    "失敗"
  ],
  "已取消": [
    "Cancelled",
    "キャンセル済み"
  ],
  "图库": [
    "Library",
    "ライブラリ"
  ],
  "标签": [
    "Tags",
    "タグ"
  ],
  "设置": [
    "Settings",
    "設定"
  ],
  "回收站": [
    "Recycle bin",
    "ごみ箱"
  ],
  "隐藏内容": [
    "Hidden items",
    "非表示の項目"
  ],
  "足迹": [
    "Places",
    "足跡"
  ],
  "重复检测": [
    "Duplicate detection",
    "重複検出"
  ],
  "已复制；原文件可能保留 EXIF": [
    "Copied. Originals may retain EXIF.",
    "コピーしました。元のファイルにはEXIFが残る場合があります"
  ],
  "成功 {0} 项；{1}": [
    "{0} items succeeded; {1}",
    "{0} 項目が成功しました；{1}"
  ],
  "已处理 {0} 项": [
    "Processed {0} items",
    "{0} 項目を処理しました"
  ],
  "已取消，未执行": [
    "Cancelled before processing",
    "処理前にキャンセルしました"
  ],
  "正在按入站策略处理到期项目…": [
    "Handling expired items according to their recycle-bin policy…",
    "ごみ箱の設定に従って期限切れの項目を処理中…"
  ],
  "光匣": [
    "Lumina",
    "Lumina"
  ],
  "局域网状态": [
    "LAN status",
    "LAN接続状態"
  ],
  "主题": [
    "Theme",
    "テーマ"
  ],
  "任务状态": [
    "Task status",
    "タスクの状態"
  ],
  "任务状态{0}": [
    "Task status{0}",
    "タスクの状態{0}"
  ],
  " · {0} 项进行中": [
    " · {0} active",
    " · {0} 件を実行中"
  ],
  "管理员": [
    "Administrator",
    "管理者"
  ],
  "管": [
    "A",
    "管"
  ],
  "常规": [
    "General",
    "一般"
  ],
  "账号管理": [
    "Accounts",
    "アカウント"
  ],
  "关于": [
    "About",
    "バージョン情報"
  ],
  "图库存储": [
    "Library storage",
    "ライブラリのストレージ"
  ],
  "照片": [
    "Photos",
    "写真"
  ],
  "· 视频": [
    "· Videos",
    "· 動画"
  ],
  "项 · 照片": [
    "items · Photos",
    "項目 · 写真"
  ],
  "选择文件导入，也可Ctrl+V粘贴或拖入文件夹": [
    "Select files to import, paste with Ctrl+V, or drag in a folder",
    "ファイルを選択、Ctrl+Vで貼り付け、またはフォルダーをドラッグしてインポート"
  ],
  "＋ 导入": [
    "＋ Import",
    "＋ インポート"
  ],
  "全部": [
    "All",
    "すべて"
  ],
  "视频": [
    "Videos",
    "動画"
  ],
  "标签：{0}": [
    "Tags: {0}",
    "タグ：{0}"
  ],
  "有": [
    "Has tags",
    "あり"
  ],
  "文件名包含": [
    "File name contains",
    "ファイル名に含む"
  ],
  "文件名不包含": [
    "File name does not contain",
    "ファイル名に含まない"
  ],
  "文件格式": [
    "File format",
    "ファイル形式"
  ],
  "标签包含": [
    "Tag includes",
    "タグを含む"
  ],
  "标签排除": [
    "Tag excludes",
    "タグを除外"
  ],
  "输入后按回车": [
    "Type, then press Enter",
    "入力してEnterキーを押してください"
  ],
  "搜索照片、视频或标签…": [
    "Search photos, videos or tags…",
    "写真、動画、タグを検索…"
  ],
  "文件名建议": [
    "File name suggestions",
    "ファイル名の候補"
  ],
  "文件格式建议": [
    "File format suggestions",
    "ファイル形式の候補"
  ],
  "标签建议": [
    "Tag suggestions",
    "タグの候補"
  ],
  "没有任何标签的媒体": [
    "Media without any tags",
    "タグのないメディア"
  ],
  "缩略图大小": [
    "Thumbnail size",
    "サムネイルのサイズ"
  ],
  "视图切换": [
    "Switch view",
    "表示を切り替え"
  ],
  "默认视图": [
    "Default view",
    "既定の表示"
  ],
  "时间视图": [
    "Timeline view",
    "タイムライン表示"
  ],
  "瀑布视图": [
    "Masonry view",
    "タイル表示"
  ],
  "列表": [
    "List",
    "一覧表示"
  ],
  "当前倒序，点击切换为正序": [
    "Descending; click to sort ascending",
    "降順です。クリックで昇順に変更"
  ],
  "当前正序，点击切换为倒序": [
    "Ascending; click to sort descending",
    "昇順です。クリックで降順に変更"
  ],
  "倒序，点击切换为正序": [
    "Descending; click for ascending",
    "降順。クリックで昇順"
  ],
  "正序，点击切换为倒序": [
    "Ascending; click for descending",
    "昇順。クリックで降順"
  ],
  "年": [
    "Year",
    "年"
  ],
  "月": [
    "Month",
    "月"
  ],
  "图库起点": [
    "Start of library",
    "ライブラリの先頭"
  ],
  "重试": [
    "Retry",
    "再試行"
  ],
  "正在加载该位置的媒体…": [
    "Loading media at this position…",
    "この位置のメディアを読み込み中…"
  ],
  "没有匹配媒体": [
    "No matching media",
    "一致するメディアがありません"
  ],
  "还没有媒体": [
    "No media yet",
    "メディアがまだありません"
  ],
  "尝试更换文件名或标签。": [
    "Try a different file name or tag.",
    "別のファイル名やタグをお試しください。"
  ],
  "添加一个本地目录开始建立图库。": [
    "Add a local directory to start your library.",
    "ローカルのディレクトリを追加してライブラリを作成しましょう。"
  ],
  "添加图库目录": [
    "Add library directory",
    "ライブラリのディレクトリを追加"
  ],
  "{0}年{1}月": [
    "{0}/{1}",
    "{0}年{1}月"
  ],
  "编辑模式": [
    "Edit mode",
    "編集モード"
  ],
  "已选择 {0} 项": [
    "{0} items selected",
    "{0} 項目を選択"
  ],
  "未选择媒体": [
    "No media selected",
    "メディアが未選択です"
  ],
  "编辑模式说明": [
    "About edit mode",
    "編集モードについて"
  ],
  "关闭：点击空白处清空选择项。": [
    "Off: clicking a blank area clears the selection.",
    "オフ：空白部分をクリックすると選択を解除します。"
  ],
  "开启：点击空白处不清空选择项，多选操作反选项目，编辑操作成功后清空选择项": [
    "On: clicking a blank area keeps the selection; multi-select toggles items; successful edits clear the selection.",
    "オン：空白部分をクリックしても選択を保持し、複数選択で選択状態を反転します。編集の成功後に選択を解除します。"
  ],
  "拖动空白处框选 · 框选 / Shift 多选可反选": [
    "Drag a blank area to select · Box / Shift selection toggles items",
    "空白部分をドラッグして範囲選択 · 範囲／Shift選択で反転"
  ],
  "拖动空白处框选 · Ctrl / Shift 多选": [
    "Drag a blank area to select · Ctrl / Shift for multiple selection",
    "空白部分をドラッグして範囲選択 · Ctrl／Shiftで複数選択"
  ],
  "加入相册": [
    "Add to album",
    "アルバムに追加"
  ],
  "编辑标签": [
    "Edit tags",
    "タグを編集"
  ],
  "导出": [
    "Export",
    "エクスポート"
  ],
  "隐藏": [
    "Hide",
    "非表示"
  ],
  "删除": [
    "Delete",
    "削除"
  ],
  "相册已创建": [
    "Album created",
    "アルバムを作成しました"
  ],
  "相册已更新": [
    "Album updated",
    "アルバムを更新しました"
  ],
  "已加入 {0} 个相册": [
    "Added to {0} albums",
    "{0} 件のアルバムに追加しました"
  ],
  "删除相册「{0}」？仅移除相册和媒体引用，保留原文件。": [
    "Delete album “{0}”? Only the album and media references will be removed. Original files will be kept.",
    "アルバム「{0}」を削除しますか？アルバムとメディアの参照のみを削除し、元のファイルは保持します。"
  ],
  "相册已删除": [
    "Album deleted",
    "アルバムを削除しました"
  ],
  "设置 · 常规": [
    "Settings · General",
    "設定 · 一般"
  ],
  "设置 · 主题": [
    "Settings · Theme",
    "設定 · テーマ"
  ],
  "设置 · 账号管理": [
    "Settings · Accounts",
    "設定 · アカウント"
  ],
  "设置 · 关于": [
    "Settings · About",
    "設定 · バージョン情報"
  ],
  "管理图库目录、索引状态和本地任务。": [
    "Manage library directories, indexing and local tasks.",
    "ライブラリのディレクトリ、登録情報、ローカルタスクを管理します。"
  ],
  "管理内置主题与自定义主题。": [
    "Manage built-in and custom themes.",
    "組み込みテーマとカスタムテーマを管理します。"
  ],
  "本机账号功能将在后续版本接入。": [
    "Local accounts will be available in a future version.",
    "ローカルアカウント機能は今後のバージョンで追加予定です。"
  ],
  "光匣 Lumina 本地照片与视频管理器。": [
    "Lumina local photo and video manager.",
    "ローカルの写真・動画管理ソフト Lumina。"
  ],
  "本机管理员": [
    "Local administrator",
    "ローカル管理者"
  ],
  "光匣 Lumina": [
    "Lumina",
    "Lumina"
  ],
  "当前主题 · 蓝白基础主题": [
    "Current theme · Blue and white",
    "現在のテーマ · ブルー＆ホワイト"
  ],
  "当前主题 · 黑色主题": [
    "Current theme · Black",
    "現在のテーマ · ブラック"
  ],
  "浅色": ["Light", "ライト"],
  "黑色": ["Black", "ブラック"],
  "Lumina Black": ["Lumina Black", "Lumina Black"],
  "Lumina Light": ["Lumina Light", "Lumina Light"],
  "本地数据由当前 Windows 用户管理。": [
    "Local data is managed by the current Windows user.",
    "ローカルデータは現在のWindowsユーザーが管理します。"
  ],
  "开发阶段 M2 · 本地整理": [
    "Milestone M2 · Local organization",
    "開発段階 M2 · ローカル整理"
  ],
  "自定义主题将在后续版本接入": [
    "Custom themes are planned for a future version",
    "カスタムテーマは今後のバージョンで追加予定です"
  ],
  "管理主题": [
    "Manage themes",
    "テーマを管理"
  ],
  "目录规则已保存，正在后台应用于已索引媒体": [
    "Directory rules saved; applying to indexed media in the background",
    "ディレクトリのルールを保存しました。登録済みメディアにバックグラウンドで適用中です"
  ],
  "目录已添加，正在后台扫描并应用规则": [
    "Directory added; scanning and applying rules in the background",
    "ディレクトリを追加しました。バックグラウンドでスキャンとルール適用を実行中です"
  ],
  "目录设置已保存": [
    "Directory settings saved",
    "ディレクトリ設定を保存しました"
  ],
  "已选择": [
    "Selected",
    "選択済み"
  ],
  "目录：": [
    "Directory:",
    "ディレクトリ："
  ],
  "· 包含子目录和隐藏/停用项目，不含回收站": [
    "· Includes subdirectories and hidden/disabled items; excludes recycle bin",
    "· 子ディレクトリ、非表示・無効項目を含む。ごみ箱は対象外"
  ],
  "当前标签": [
    "Current tags",
    "現在のタグ"
  ],
  "正在读取标签…": [
    "Reading tags…",
    "タグを読み込み中…"
  ],
  "选中媒体暂无标签": [
    "Selected media have no tags",
    "選択したメディアにタグはありません"
  ],
  "移除所有选中媒体的该标签": [
    "Remove this tag from all selected media",
    "選択したすべてのメディアからこのタグを削除"
  ],
  "只有所有选中媒体共有的标签才能移除": [
    "Only tags shared by all selected media can be removed",
    "選択したすべてのメディアに共通するタグのみ削除できます"
  ],
  "连续添加": [
    "Keep adding",
    "続けて追加"
  ],
  "添加": [
    "Add",
    "追加"
  ],
  "只有所有选中媒体都拥有的共同标签可以移除。": [
    "Only tags present on every selected item can be removed.",
    "選択したすべてのメディアに付いている共通タグのみ削除できます。"
  ],
  "完成": [
    "Done",
    "完了"
  ],
  "打开": [
    "Open",
    "開く"
  ],
  "复制": [
    "Copy",
    "コピー"
  ],
  "文件": [
    "File",
    "ファイル"
  ],
  "图片": [
    "Image",
    "画像"
  ],
  "幻灯片": [
    "Slideshow",
    "スライドショー"
  ],
  "加入相册…": [
    "Add to album…",
    "アルバムに追加…"
  ],
  "设置为封面": [
    "Set as cover",
    "カバーに設定"
  ],
  "编辑标签…": [
    "Edit tags…",
    "タグを編集…"
  ],
  "取消隐藏": [
    "Unhide",
    "非表示を解除"
  ],
  "原图": [
    "Original image",
    "元の画像"
  ],
  "详情": [
    "Details",
    "詳細"
  ],
  "在资源管理器中打开": [
    "Show in File Explorer",
    "エクスプローラーで開く"
  ],
  "加入排除项": [
    "Add to exclusions",
    "除外項目に追加"
  ],
  "从此相册移出": [
    "Remove from this album",
    "このアルバムから外す"
  ],
  "永久删除": [
    "Delete permanently",
    "完全に削除"
  ],
  "永久删除 {0} 项文件？这会从磁盘彻底删除，无法还原。": [
    "Permanently delete {0} files? They will be removed from disk and cannot be restored.",
    "{0} 件のファイルを完全に削除しますか？ディスクから削除され、復元できなくなります。"
  ],
  "{0} {1} 项 · {2}": [
    "{0} {1} items · {2}",
    "{0} {1} 項目 · {2}"
  ],
  "已排除": [
    "Excluded",
    "除外しました"
  ],
  "已移出": [
    "Removed",
    "外しました"
  ],
  "正在撤销…": [
    "Undoing…",
    "取り消し中…"
  ],
  "撤销": [
    "Undo",
    "元に戻す"
  ],
  "关闭撤销提示": [
    "Dismiss undo notice",
    "取り消し通知を閉じる"
  ],
  "{0} 项已移入软件回收站": [
    "{0} items moved to the app recycle bin",
    "{0} 項目をソフトのごみ箱に移動しました"
  ],
  "正在还原…": [
    "Restoring…",
    "復元中…"
  ],
  "撤销删除": [
    "Undo deletion",
    "削除を元に戻す"
  ],
  "移动缓存": [
    "Move cache",
    "キャッシュを移動"
  ],
  "导入媒体": [
    "Import media",
    "メディアをインポート"
  ],
  "清理缓存": [
    "Clear cache",
    "キャッシュを消去"
  ],
  "目录规则整理": [
    "Apply directory rules",
    "ディレクトリのルールを適用"
  ],
  "生成缩略图": [
    "Generate thumbnails",
    "サムネイルを生成"
  ],
  "还原": [
    "Restore",
    "復元"
  ],
  "清理回收站": [
    "Empty recycle bin",
    "ごみ箱を整理"
  ],
  "更新隐藏状态": [
    "Update hidden status",
    "非表示状態を更新"
  ],
  "相似检测": [
    "Similarity detection",
    "類似検出"
  ],
  "地理整理": [
    "Organize locations",
    "位置情報を整理"
  ],
  "任务": [
    "Task",
    "タスク"
  ],
  "{0}成功 · {1} 项": [
    "{0} succeeded · {1} items",
    "{0}に成功 · {1} 項目"
  ],
  "{0}完成 · {1} 项成功，{2} 项失败": [
    "{0} completed · {1} succeeded, {2} failed",
    "{0}が完了 · {1} 項目成功、{2} 項目失敗"
  ],
  "{0}已取消 · 已处理 {1}/{2} 项": [
    "{0} cancelled · {1}/{2} items processed",
    "{0}をキャンセル · {1}/{2} 項目処理済み"
  ],
  "已加入处理队列": [
    "Queued for processing",
    "処理キューに追加しました"
  ],
  "正在后台处理": [
    "Processing in the background",
    "バックグラウンドで処理中"
  ],
  "· 新预览暂时等待": [
    "· New previews are waiting",
    "· 新しいプレビューは待機中"
  ],
  "{0}{1} · {2}/{3} 项 · {4}%": [
    "{0}{1} · {2}/{3} items · {4}%",
    "{0}{1} · {2}/{3} 項目 · {4}%"
  ],
  "查看进度": [
    "View progress",
    "進行状況を見る"
  ],
  "关闭任务提示": [
    "Dismiss task notice",
    "タスク通知を閉じる"
  ],
  "缓存迁移完成": [
    "Cache migration complete",
    "キャッシュの移行が完了しました"
  ],
  "第 2/2 步 · 清理旧缓存": [
    "Step 2/2 · Cleaning old cache",
    "手順 2/2 · 古いキャッシュを削除中"
  ],
  "第 1/2 步 · 复制并校验": [
    "Step 1/2 · Copying and verifying",
    "手順 1/2 · コピーして検証中"
  ],
  "{0} · {1}/{2} 个{3}": [
    "{0} · {1}/{2} files{3}",
    "{0} · {1}/{2} ファイル{3}"
  ],
  " · 总进度 {0}%": [
    " · Overall {0}%",
    " · 全体の進捗 {0}%"
  ],
  "缓存已移动到新位置{0}": [
    "Cache moved to the new location{0}",
    "キャッシュを新しい場所へ移動しました{0}"
  ],
  "缓存位置保持不变": [
    "Cache location unchanged",
    "キャッシュの場所は変更していません"
  ],
  "缓存设置": [
    "Cache settings",
    "キャッシュ設定"
  ],
  "管理缩略图、图片预览和视频兼容缓存的位置。": [
    "Manage storage for thumbnails, image previews and compatible video cache.",
    "サムネイル、画像プレビュー、互換動画キャッシュの保存先を管理します。"
  ],
  "当前媒体缓存路径": [
    "Current media cache path",
    "現在のメディアキャッシュの場所"
  ],
  "正在核对缓存与目标空间…": [
    "Checking cache and available destination space…",
    "キャッシュと移動先の空き容量を確認中…"
  ],
  "正在核对…": [
    "Checking…",
    "確認中…"
  ],
  "更改缓存目录": [
    "Change cache directory",
    "キャッシュの保存先を変更"
  ],
  "选择新目录并确认后移动缓存。现有缓存保留当前位置；新安装且没有旧缓存时默认使用软件目录。": [
    "Choose a new directory and confirm to move the cache. Existing caches stay at their current location until moved. Fresh installations default to the app directory.",
    "新しいディレクトリを選んで確認するとキャッシュを移動します。移動するまでは現在の場所を使用します。新規インストール時はソフトのディレクトリが既定です。"
  ],
  "数据库、图库原文件和界面运行缓存保持原位。媒体缓存移动成功后切换使用，并清理已验证的旧副本；无法移动的文件会保留。": [
    "The database, original media and UI runtime cache stay in place. After a successful move, verified old copies are removed. Files that cannot be moved are kept.",
    "データベース、元のメディア、画面の実行時キャッシュは移動しません。移動成功後、検証済みの古いコピーを削除します。移動できないファイルは保持します。"
  ],
  "移动媒体缓存": [
    "Move media cache",
    "メディアキャッシュを移動"
  ],
  "确认移动": [
    "Confirm move",
    "移動を確認"
  ],
  "将 {0} 个媒体缓存（{1}）从「{2}」移动到「{3}」。复制并校验成功后才切换；切换前取消或失败继续使用原目录。{4}图库原文件和数据库不移动。": [
    "Move {0} cache files ({1}) from “{2}” to “{3}”. The new location is used only after copying and verification succeed. Cancelling or failing before the switch keeps the original location.{4} Original media and the database will not be moved.",
    "{0} 件のキャッシュ（{1}）を「{2}」から「{3}」へ移動します。コピーと検証に成功してから保存先を切り替えます。切り替え前のキャンセルや失敗時は元の場所を使用します。{4}元のメディアとデータベースは移動しません。"
  ],
  " {0} 个未识别或受保护的文件将保留原处。": [
    " {0} unrecognized or protected files will remain in place.",
    " {0} 件の不明または保護されたファイルは元の場所に保持します。"
  ],
  "搜索当前媒体": [
    "Search current media",
    "表示中のメディアを検索"
  ],
  "{0}（目录{1}）": [
    "{0} (directory {1})",
    "{0}（ディレクトリ{1}）"
  ],
  "目录设置": [
    "Directory settings",
    "ディレクトリ設定"
  ],
  "添加和管理图库目录、目录规则及扫描状态。": [
    "Add and manage library directories, directory rules and scan status.",
    "ライブラリのディレクトリ、ルール、スキャン状態を追加・管理します。"
  ],
  "＋ 添加目录": [
    "＋ Add directory",
    "＋ ディレクトリを追加"
  ],
  "实时监听启用的图库目录": [
    "Watch enabled library directories for changes",
    "有効なライブラリディレクトリの変更を監視"
  ],
  "图库目录": [
    "Library directories",
    "ライブラリのディレクトリ"
  ],
  "个目录": [
    "directories",
    "ディレクトリ"
  ],
  "已索引媒体": [
    "Indexed media",
    "登録済みメディア"
  ],
  "个相册": [
    "albums",
    "アルバム"
  ],
  "尚未添加目录": [
    "No directories added",
    "ディレクトリが未登録です"
  ],
  "添加本地目录后，Lumina 会建立索引。": [
    "Add a local directory for Lumina to index.",
    "ローカルディレクトリを追加すると、Luminaが登録情報を作成します。"
  ],
  "启用中": [
    "Enabled",
    "有効"
  ],
  "停用中": [
    "Disabled",
    "無効"
  ],
  "为目录内已有媒体批量设置普通标签，新增文件不会自动继承": [
    "Apply regular tags to existing media in this directory; new files do not inherit them",
    "このディレクトリ内の既存メディアに通常タグを一括追加します。新しいファイルには継承されません"
  ],
  "重新扫描": [
    "Rescan",
    "再スキャン"
  ],
  "启用图库目录 {0}": [
    "Enable library directory {0}",
    "ライブラリディレクトリ {0} を有効にする"
  ],
  "移除": [
    "Remove",
    "削除"
  ],
  "共": [
    "Total",
    "合計"
  ],
  "个目录 · 每页10条": [
    "directories · 10 per page",
    "ディレクトリ · 1ページ10件"
  ],
  "上一页": [
    "Previous page",
    "前のページ"
  ],
  "下一页": [
    "Next page",
    "次のページ"
  ],
  "{0}（子目录{1}）": [
    "{0} (subdirectory {1})",
    "{0}（子ディレクトリ{1}）"
  ],
  "编辑目录": [
    "Edit directory",
    "ディレクトリを編集"
  ],
  "确认添加目录": [
    "Confirm directory addition",
    "ディレクトリの追加を確認"
  ],
  "目录名称": [
    "Directory name",
    "ディレクトリ名"
  ],
  "正在读取目录索引…": [
    "Reading directory index…",
    "ディレクトリの登録情報を読み込み中…"
  ],
  "正在统计目录并生成内容预览…": [
    "Counting files and preparing preview…",
    "ファイル数の集計とプレビューの準備中…"
  ],
  "已索引媒体 {0} 项": [
    "{0} indexed media items",
    "登録済みメディア {0} 項目"
  ],
  "总文件 {0} 个": [
    "{0} files in total",
    "全ファイル {0} 件"
  ],
  "可识别媒体": [
    "Recognized media",
    "認識可能なメディア"
  ],
  "项 ·": [
    "items ·",
    "項目 ·"
  ],
  "已知目录 · 保存设置不会重新扫描文件": [
    "Known directory · Saving will not rescan files",
    "登録済みディレクトリ · 保存しても再スキャンしません"
  ],
  "目录 · 其他文件 {0} 个不导入": [
    "directories · {0} other files excluded",
    "ディレクトリ · その他 {0} ファイルは対象外"
  ],
  "自动创建相册": [
    "Automatically create albums",
    "アルバムを自動作成"
  ],
  "根据原目录层级创建相册": [
    "Create albums using the original directory hierarchy",
    "元のディレクトリ階層でアルバムを作成"
  ],
  "相册内容随目录新增媒体自动补充。关闭选项会停止自动更新，已经生成的相册和内容保留。": [
    "New media in this directory are automatically added to the album. Disabling this stops updates; existing albums and contents are kept.",
    "ディレクトリに追加したメディアは自動的にアルバムに追加されます。無効にすると更新を停止しますが、既存のアルバムと内容は保持します。"
  ],
  "目录标签": [
    "Directory tags",
    "ディレクトリタグ"
  ],
  "每个目录可设置多个标签，回车或点击添加，× 移除。下级文件和新增媒体自动继承，标签层级最多 5 级。": [
    "Set multiple tags per directory. Press Enter or click to add; × removes. Subdirectories and new media inherit tags automatically, up to 5 levels.",
    "各ディレクトリに複数のタグを設定できます。Enterまたはクリックで追加、×で削除します。下位のファイルと新しいメディアに自動継承し、最大5階層まで設定できます。"
  ],
  "按目录名填入标签": [
    "Use directory names as tags",
    "ディレクトリ名をタグに入力"
  ],
  "查找子目录…": [
    "Find subdirectories…",
    "子ディレクトリを検索…"
  ],
  "查找子目录": [
    "Find subdirectories",
    "子ディレクトリを検索"
  ],
  " · 继承 {0}": [
    " · Inherits {0}",
    " · 継承 {0}"
  ],
  "目录标签 {0}": [
    "Directory tag {0}",
    "ディレクトリタグ {0}"
  ],
  "根目录": [
    "Root directory",
    "ルートディレクトリ"
  ],
  "显示更多目录 · 还有": [
    "Show more directories · Remaining",
    "さらに表示 · 残り"
  ],
  "移除本目录的全部标签只取消本目录规则，仍继承上级标签；普通标签保留；目录标签使用带文件夹标识的样式。统计包含已知格式，实际入库会校验文件是否能读取；不支持的格式不会显示。": [
    "Removing all tags here clears only this directory’s rules; inherited and regular tags remain. Directory tags have a folder badge. Counts cover known formats; files are checked during import. Unsupported files are not shown.",
    "ここですべてのタグを外しても、上位から継承したタグや通常タグは保持されます。ディレクトリタグにはフォルダーの印が付きます。集計は既知の形式が対象で、登録時に読み取り可否を確認します。非対応の形式は表示しません。"
  ],
  "个目录暂时无法读取：": [
    "directories could not be read:",
    "件のディレクトリを読み取れません："
  ],
  "重新读取目录": [
    "Read directory again",
    "ディレクトリを再読み込み"
  ],
  "重新预览": [
    "Refresh preview",
    "プレビューを更新"
  ],
  "正在保存规则…": [
    "Saving rules…",
    "ルールを保存中…"
  ],
  "保存并后台应用": [
    "Save and apply in background",
    "保存してバックグラウンドで適用"
  ],
  "确认并后台添加": [
    "Confirm and add in background",
    "確認してバックグラウンドで追加"
  ],
  "＋ 新建目录标签「{0}」": [
    "＋ Create directory tag “{0}”",
    "＋ ディレクトリタグ「{0}」を作成"
  ],
  "已有同名普通标签，使用「{0}」": [
    "A regular tag has this name; use “{0}”",
    "同名の通常タグがあるため「{0}」を使用"
  ],
  "移除目录标签 {0}": [
    "Remove directory tag {0}",
    "ディレクトリタグ {0} を削除"
  ],
  "继续添加标签…": [
    "Add another tag…",
    "さらにタグを追加…"
  ],
  "搜索或输入标签…": [
    "Search or enter a tag…",
    "タグを検索または入力…"
  ],
  "{0}建议": [
    "{0} suggestions",
    "{0}の候補"
  ],
  "请先勾选要删除的重复副本": [
    "Select duplicate copies to delete first",
    "削除する重複ファイルを選択してください"
  ],
  "请先勾选要删除的相似照片": [
    "Select similar photos to delete first",
    "削除する類似写真を選択してください"
  ],
  "重复与相似检测": [
    "Duplicates and similar photos",
    "重複・類似写真の検出"
  ],
  "按文件内容核验，只删除勾选的文件。": ["Files are compared by content. Only checked files will be deleted.", "ファイルの内容を照合し、チェックしたファイルのみ削除します。"],
  "按视觉特征查找相近照片，需人工比较确认。视频暂不参与相似检测。": [
    "Find visually similar photos and compare them before deleting. Videos are not included.",
    "見た目が似ている写真を検出します。削除前に比較してご確認ください。動画は対象外です。"
  ],
  "刷新": [
    "Refresh",
    "更新"
  ],
  "开始检测": [
    "Start detection",
    "検出を開始"
  ],
  "检测相似照片": [
    "Find similar photos",
    "類似写真を検出"
  ],
  "完全重复": [
    "Exact duplicates",
    "完全一致"
  ],
  "相似照片": [
    "Similar photos",
    "類似写真"
  ],
  "匹配程度": [
    "Match threshold",
    "一致の基準"
  ],
  "相似匹配程度": [
    "Similarity threshold",
    "類似の基準"
  ],
  "严格": [
    "Strict",
    "厳密"
  ],
  "标准": [
    "Standard",
    "標準"
  ],
  "宽松": [
    "Relaxed",
    "緩い"
  ],
  "张照片已有特征": [
    "photos have visual features",
    "枚の写真に特徴データあり"
  ],
  "组 ·": [
    "groups ·",
    "グループ ·"
  ],
  "个重复文件": [
    "duplicate files",
    "重複ファイル"
  ],
  "张相似照片": [
    "similar photos",
    "類似写真"
  ],
  "总计": [
    "Total",
    "合計"
  ],
  " · 多余副本 {0} 项 · 可释放 {1}": [
    " · {0} extra copies · {1} recoverable",
    " · 余分なコピー {0} 件 · 解放可能 {1}"
  ],
  "已勾选": [
    "Selected",
    "選択済み"
  ],
  "清空勾选": [
    "Clear selection",
    "選択を解除"
  ],
  "全选": [
    "Select all",
    "すべて選択"
  ],
  "全选会跳过每组的保留文件。仍可手动勾选保留文件，删除整组需额外确认。": ["Select all skips the file to keep in each group. You can still check it manually. Deleting an entire group requires confirmation.", "すべて選択では各グループで残すファイルを除外します。手動で選択できますが、グループ全体の削除には追加の確認が必要です。"],
  "全选包含代表照片。删除整组需额外确认。": ["Select all includes the reference photo. Deleting an entire group requires confirmation.", "すべて選択には代表写真も含まれます。グループ全体の削除には追加の確認が必要です。"],
  "正在对比照片特征…": [
    "Comparing photo features…",
    "写真の特徴を比較中…"
  ],
  "正在核对重复文件…": [
    "Checking duplicate files…",
    "重複ファイルを確認中…"
  ],
  "重复组": [
    "Duplicate group",
    "重複グループ"
  ],
  "相似组": [
    "Similar group",
    "類似グループ"
  ],
  "相似组 {0} 全选": [
    "Select all in similar group {0}",
    "類似グループ {0} をすべて選択"
  ],
  "删除本组勾选项": [
    "Delete selected items in this group",
    "このグループの選択項目を削除"
  ],
  "代表照片": [
    "Representative photo",
    "代表写真"
  ],
  "与代表照片相似度 {0}%": [
    "{0}% similar to representative",
    "代表写真との類似度 {0}%"
  ],
  "对比": [
    "Compare",
    "比較"
  ],
  "保留此项 {0}": ["Keep {0}", "{0} を残す"],
  "保留文件 {0}": ["File to keep · {0}", "残すファイル · {0}"],
  "保留文件": ["File to keep", "残すファイル"],
  "保留此项": ["Keep this file", "これを残す"],
  "当前文件": ["Current file", "現在のファイル"],
  "左侧为保留文件 · 右侧": ["File to keep on the left · Right", "左は残すファイル · 右は"],
  "删除 {0}": [
    "Delete {0}",
    "{0} を削除"
  ],
  "删除此项": [
    "Delete this item",
    "この項目を削除"
  ],
  "显示更多文件 · 还有": [
    "Show more files · Remaining",
    "さらにファイルを表示 · 残り"
  ],
  "暂无内容相同的文件": [
    "No identical files found",
    "内容が同じファイルはありません"
  ],
  "暂无达到匹配程度的相似照片": [
    "No photos meet the similarity threshold",
    "基準を満たす類似写真はありません"
  ],
  "运行检测后会在这里显示结果。": [
    "Results will appear here after detection.",
    "検出後、ここに結果が表示されます。"
  ],
  "可先运行检测，或调整匹配程度后查看。": [
    "Run detection or change the match threshold.",
    "検出を実行するか、一致の基準を変更してください。"
  ],
  "继续下滑加载更多分组": [
    "Scroll down to load more groups",
    "下へスクロールしてグループを読み込む"
  ],
  "本次删除": [
    "This deletion",
    "今回の削除"
  ],
  "个文件 · 占用": [
    "files · Using",
    "ファイル · 使用容量"
  ],
  "本次共保留": [
    "Keeping a total of",
    "合計で保持する数"
  ],
  "份文件": [
    "files",
    "ファイル"
  ],
  "；相似照片可能包含不同内容，请核对后确认。": [
    "; similar photos may contain different content. Review before confirming.",
    "。類似写真には異なる内容が含まれる場合があります。確認してから実行してください。"
  ],
  "组的全部文件，这些组将不保留任何文件。": [
    "entire groups. No files in these groups will be kept.",
    "グループの全ファイルを削除します。これらのグループにはファイルが残りません。"
  ],
  "我确认删除这些组的全部文件": [
    "I confirm deleting all files in these groups",
    "これらのグループの全ファイルを削除することを確認しました"
  ],
  "保留最大文件": [
    "Keep the largest file",
    "最大サイズのファイルを保持"
  ],
  "勾选后始终保留最大文件；未勾选时按手动勾选删除": [
    "When checked, always keep the largest file; otherwise delete the manually selected files",
    "オンの場合は最大のファイルを保持し、オフの場合は手動で選択したファイルを削除します"
  ],
  "正在重新计算保留项…": [
    "Recalculating files to keep…",
    "保持するファイルを再計算中…"
  ],
  "查看保留项": [
    "View files to keep",
    "保持するファイルを見る"
  ],
  "本次涉及的组没有保留项。": [
    "No files will be kept in the affected groups.",
    "対象グループには保持するファイルがありません。"
  ],
  "放大预览 {0}": [
    "Enlarged preview of {0}",
    "{0} の拡大プレビュー"
  ],
  "视频预览暂不可用": [
    "Video preview is unavailable",
    "動画のプレビューを利用できません"
  ],
  "正在准备短片预览…": [
    "Preparing video preview…",
    "動画のプレビューを準備中…"
  ],
  "首次设置缓存目录": [
    "First-time cache setup",
    "初回のキャッシュ設定"
  ],
  "确认缓存目录": [
    "Confirm cache directory",
    "キャッシュの場所を確認"
  ],
  "先确定缩略图和预览的保存位置，再开始扫描。后续图库沿用此位置，可在常规设置中迁移。": [
    "Choose where thumbnails and previews are stored before scanning. Later libraries use this location; it can be moved in general settings.",
    "スキャン前にサムネイルとプレビューの保存先を選択してください。以降のライブラリもこの場所を使用します。一般設定から移動できます。"
  ],
  "首次媒体缓存路径": [
    "Initial media cache path",
    "初回のメディアキャッシュ保存先"
  ],
  "正在读取缓存位置…": [
    "Reading cache location…",
    "キャッシュの場所を読み込み中…"
  ],
  "选择缓存目录": [
    "Choose cache directory",
    "キャッシュの場所を選択"
  ],
  "正在检查缓存目录…": [
    "Checking cache directory…",
    "キャッシュの場所を確認中…"
  ],
  "磁盘可用空间：": [
    "Available disk space:",
    "ディスクの空き容量："
  ],
  "· 确认添加后开始使用此位置": [
    "· This location will be used after confirming",
    "· 追加を確認後、この場所を使用します"
  ],
  "文件修改时间": [
    "File modification time",
    "ファイルの更新日時"
  ],
  "拍摄时间（缺失时按文件修改时间）": [
    "Capture time (falls back to file modification time)",
    "撮影日時（ない場合はファイルの更新日時）"
  ],
  "文件名": [
    "File name",
    "ファイル名"
  ],
  "文件大小": [
    "File size",
    "ファイルサイズ"
  ],
  "缩略图无法显示": [
    "Thumbnail unavailable",
    "サムネイルを表示できません"
  ],
  "封面与地点内排序一致：按{0}{1}，跳过隐藏和无法显示的项目，取前4张可用照片": [
    "Cover order matches the place view: {0}, {1}. Uses the first 4 displayable photos, skipping hidden or unreadable items.",
    "カバーは場所内と同じ並び順（{0}・{1}）です。非表示や表示できない項目を除き、先頭の表示可能な写真4枚を使用します"
  ],
  "倒序": [
    "Descending",
    "降順"
  ],
  "正序": [
    "Ascending",
    "昇順"
  ],
  "封面候选加载失败": [
    "Failed to load cover candidates",
    "カバー候補を読み込めませんでした"
  ],
  "暂无可用封面": [
    "No cover available",
    "表示可能なカバーがありません"
  ],
  "正在加载封面…": [
    "Loading covers…",
    "カバーを読み込み中…"
  ],
  "重试封面": [
    "Retry covers",
    "カバーを再読み込み"
  ],
  "继续加载封面": [
    "Load more cover candidates",
    "カバー候補をさらに読み込む"
  ],
  "地区未标注": [
    "Region unspecified",
    "地域未設定"
  ],
  "查看地点 {0}": [
    "View place {0}",
    "場所 {0} を表示"
  ],
  "{0}年 {1}项": [
    "{0} · {1} items",
    "{0}年 {1}項目"
  ],
  "未知时间": [
    "Unknown date",
    "日時不明"
  ],
  "已隐藏内容": [
    "Hidden content",
    "非表示の内容"
  ],
  "媒体类型": [
    "Media type",
    "メディアの種類"
  ],
  "暂无媒体": [
    "No media",
    "メディアがありません"
  ],
  "取消标签隐藏": [
    "Unhide tag media",
    "タグによる非表示を解除"
  ],
  "这些媒体仍被标签隐藏": [
    "These items are still hidden by tags",
    "これらのメディアはタグによって非表示になっています"
  ],
  "关闭取消隐藏提示": [
    "Close unhide notice",
    "非表示解除の通知を閉じる"
  ],
  "所选媒体中": [
    "Among the selected media,",
    "選択したメディアのうち"
  ],
  "项受以下标签规则影响。仅取消手动隐藏仍不会显示。": [
    "items are affected by these tag rules. Removing manual hiding alone will not show them.",
    "項目は以下のタグのルールで非表示です。手動の非表示を解除しても表示されません。"
  ],
  "仅显示此项": [
    "Show only this item",
    "この項目だけ表示"
  ],
  "显示所选项": [
    "Show selected items",
    "選択した項目を表示"
  ],
  "”保留标签，仅让这些媒体忽略上面列出的隐藏标签。以后新增其他隐藏标签仍会隐藏；停用目录、回收站和文件不可用状态不受影响。": [
    "” keeps the tags and ignores only the hidden tags listed above for these items. Newly added hidden tags still apply. Disabled directories, recycle bin and unavailable files are unaffected.",
    "」はタグを保持し、これらの項目について上記の非表示タグだけを無視します。新しい非表示タグは引き続き適用されます。ディレクトリの無効化、ごみ箱、ファイルの利用可否には影響しません。"
  ],
  "正在处理…": [
    "Processing…",
    "処理中…"
  ],
  "请输入{0}": [
    "Enter {0}",
    "{0}を入力してください"
  ],
  "输入{0}": [
    "Enter {0}",
    "{0}を入力"
  ],
  "添加描述（可选）": [
    "Add a description (optional)",
    "説明を追加（任意）"
  ],
  "将": [
    "Add",
    "追加する"
  ],
  "项媒体加入所选相册": [
    "media items to the selected album",
    "件のメディアを選択したアルバムへ"
  ],
  "加入中…": [
    "Adding…",
    "追加中…"
  ],
  "确认删除": [
    "Confirm deletion",
    "削除を確認"
  ],
  "处理中…": [
    "Processing…",
    "処理中…"
  ],
  "图库时间轴": [
    "Library timeline",
    "ライブラリのタイムライン"
  ],
  "时间轴": [
    "Timeline",
    "タイムライン"
  ],
  "回到起点": [
    "Go to start",
    "先頭に戻る"
  ],
  "跳转到 {0}": [
    "Jump to {0}",
    "{0} へ移動"
  ],
  "时间轴快速定位": [
    "Quick timeline navigation",
    "タイムラインから移動"
  ],
  "无法加载媒体": [
    "Unable to load media",
    "メディアを読み込めません"
  ],
  "删除{0} {1}": [
    "Delete {0} {1}",
    "{0} {1} を削除"
  ],
  "媒体对比": [
    "Compare media",
    "メディアを比較"
  ],
  "关闭对比": [
    "Close comparison",
    "比較を閉じる"
  ],
  "当前照片": [
    "Current photo",
    "現在の写真"
  ],
  "左侧为代表项 · 右侧": [
    "Representative on the left · Right",
    "左は代表ファイル · 右は"
  ],
  "· ← / → 切换组内文件": [
    "· ← / → to switch within the group",
    "· ←／→でグループ内を切り替え"
  ],
  "上一张": [
    "Previous photo",
    "前の写真"
  ],
  "下一张": [
    "Next photo",
    "次の写真"
  ],
  "原始路径": [
    "Original path",
    "元のパス"
  ],
  "修改时间": [
    "Modified",
    "更新日時"
  ],
  "拍摄时间": [
    "Captured",
    "撮影日時"
  ],
  "未知": [
    "Unknown",
    "不明"
  ],
  "分辨率": [
    "Resolution",
    "解像度"
  ],
  "相机 / 镜头": [
    "Camera / Lens",
    "カメラ／レンズ"
  ],
  "拍摄参数": [
    "Capture settings",
    "撮影設定"
  ],
  "地点": [
    "Location",
    "場所"
  ],
  "无位置信息": [
    "No location data",
    "位置情報なし"
  ],
  "媒体详情": [
    "Media details",
    "メディアの詳細"
  ],
  "关闭详情": [
    "Close details",
    "詳細を閉じる"
  ],
  "导入设置": [
    "Import settings",
    "インポート設定"
  ],
  "复制照片与视频到指定目录，保留来源文件；文件夹递归导入并保留层级。": [
    "Copy photos and videos to a directory, keeping source files. Folder imports include subfolders and preserve their hierarchy.",
    "写真や動画を指定先へコピーし、元のファイルは保持します。フォルダーは子フォルダーも含め、階層を維持して取り込みます。"
  ],
  "导入文件": [
    "Import files",
    "ファイルをインポート"
  ],
  "批量导入文件夹": [
    "Import folders",
    "フォルダーを一括インポート"
  ],
  "粘贴导入": [
    "Paste to import",
    "貼り付けてインポート"
  ],
  "导入设置已保存": [
    "Import settings saved",
    "インポート設定を保存しました"
  ],
  "默认导入路径": [
    "Default import path",
    "既定のインポート先"
  ],
  "选择或填写导入文件夹…": [
    "Choose or enter an import folder…",
    "インポート先フォルダーを選択または入力…"
  ],
  "选择文件夹": [
    "Choose folder",
    "フォルダーを選択"
  ],
  "不再提示，以后都导入到此路径": [
    "Do not ask again; always import here",
    "今後は確認せず、この場所へインポート"
  ],
  "在图库空白处按 Ctrl+V 粘贴文件或剪贴板图片，也可将本地文件、文件夹直接拖入窗口。导入进度可在任务状态查看。": [
    "Press Ctrl+V on a blank area to import files or clipboard images, or drag local files and folders into the window. Check task status for progress.",
    "空白部分でCtrl+Vを押すとファイルやクリップボード画像を取り込めます。ローカルのファイルやフォルダーをウィンドウにドラッグすることもできます。進行状況はタスクで確認できます。"
  ],
  "正在保存…": [
    "Saving…",
    "保存中…"
  ],
  "保存导入设置": [
    "Save import settings",
    "インポート設定を保存"
  ],
  "请先完成当前导入确认": [
    "Finish the current import confirmation first",
    "現在のインポート確認を先に完了してください"
  ],
  "剪贴板中没有本地文件或图片": [
    "No local files or images in the clipboard",
    "クリップボードにローカルファイルや画像がありません"
  ],
  "请先关闭当前弹窗后再导入": [
    "Close the current dialog before importing",
    "現在のダイアログを閉じてからインポートしてください"
  ],
  "请拖入本地照片、视频或文件夹": [
    "Drag local photos, videos or folders here",
    "ローカルの写真、動画、フォルダーをドラッグしてください"
  ],
  "正在准备导入，统计照片与视频…": [
    "Preparing import and counting photos and videos…",
    "写真と動画を集計し、インポートを準備中…"
  ],
  "松开以导入照片与视频": [
    "Drop to import photos and videos",
    "ドロップして写真と動画をインポート"
  ],
  "支持多个文件或文件夹 · 复制到指定路径": [
    "Multiple files or folders · Copy to your chosen path",
    "複数のファイルやフォルダーに対応 · 指定先へコピー"
  ],
  "关闭导入": [
    "Close import",
    "インポートを閉じる"
  ],
  "项媒体 ·": [
    "media items ·",
    "メディア ·"
  ],
  "已跳过": [
    "Skipped",
    "スキップ済み"
  ],
  "项非媒体或目录链接": [
    "non-media items or directory links",
    "件の非メディアまたはディレクトリリンク"
  ],
  "等": [
    "etc.",
    "など"
  ],
  "导入路径": [
    "Import path",
    "インポート先"
  ],
  "填写完整目录路径…": [
    "Enter a full directory path…",
    "ディレクトリのフルパスを入力…"
  ],
  "不再提示，以后都导入到这个路径下": [
    "Do not ask again; always import to this path",
    "今後は確認せず、この場所へインポート"
  ],
  "可在“常规 → 导入设置”修改。默认填入上次导入路径，未勾选时仍需确认。保留来源文件和目录层级；同名文件会提示选择处理方式。": [
    "Change this in General → Import settings. The last import path is filled in automatically; confirmation is still required unless checked. Sources and folder hierarchy are kept. Choose how to handle name conflicts when prompted.",
    "「一般 → インポート設定」で変更できます。前回の保存先を自動入力しますが、チェックがない場合は毎回確認します。元のファイルと階層を保持し、同名ファイルがある場合は処理方法を選択できます。"
  ],
  "正在检查并准备导入…": [
    "Checking and preparing import…",
    "確認してインポートを準備中…"
  ],
  "确认覆盖并导入": [
    "Confirm overwrite and import",
    "上書きしてインポート"
  ],
  "确认导入": [
    "Confirm import",
    "インポートを確認"
  ],
  "同名文件处理": [
    "Name conflicts",
    "同名ファイルの処理"
  ],
  "目标目录已有": [
    "The destination already contains",
    "保存先に既存の"
  ],
  "项同名文件": [
    "files with the same name",
    "件の同名ファイルがあります"
  ],
  "同名文件处理方式": [
    "How to handle name conflicts",
    "同名ファイルの処理方法"
  ],
  "保留两者": [
    "Keep both",
    "両方を保持"
  ],
  "内容相同则复用，不同则自动编号。": [
    "Reuse identical contents; otherwise add a number automatically.",
    "内容が同じ場合は再利用し、異なる場合は自動で番号を付けます。"
  ],
  "跳过同名文件": [
    "Skip files with the same name",
    "同名ファイルをスキップ"
  ],
  "保留目标目录中的现有文件。": [
    "Keep existing files in the destination.",
    "保存先の既存ファイルを保持します。"
  ],
  "覆盖同名文件": [
    "Overwrite files with the same name",
    "同名ファイルを上書き"
  ],
  "替换目标文件，来源文件保留；覆盖后无法撤销。": [
    "Replace destination files; sources are kept. Overwriting cannot be undone.",
    "保存先のファイルを置き換え、元のファイルは保持します。上書きは取り消せません。"
  ],
  "缩略图解码失败": [
    "Thumbnail decoding failed",
    "サムネイルのデコードに失敗しました"
  ],
  "重试缩略图": [
    "Retry thumbnail",
    "サムネイルを再生成"
  ],
  "正在重试…": [
    "Retrying…",
    "再試行中…"
  ],
  "缩略图加载失败 · 重试": [
    "Thumbnail failed · Retry",
    "サムネイル読み込み失敗 · 再試行"
  ],
  "加载缩略图": [
    "Load thumbnail",
    "サムネイルを読み込む"
  ],
  "音乐未能播放：{0}": [
    "Music could not play: {0}",
    "音楽を再生できませんでした：{0}"
  ],
  "缩小": [
    "Zoom out",
    "縮小"
  ],
  "放大": [
    "Zoom in",
    "拡大"
  ],
  "适应窗口": [
    "Fit to window",
    "ウィンドウに合わせる"
  ],
  "旋转": [
    "Rotate",
    "回転"
  ],
  "停止幻灯片": [
    "Stop slideshow",
    "スライドショーを停止"
  ],
  "复制文件": [
    "Copy file",
    "ファイルをコピー"
  ],
  "复制图片": [
    "Copy image",
    "画像をコピー"
  ],
  "导出视频…": [
    "Export video…",
    "動画をエクスポート…"
  ],
  "导出原图…": [
    "Export original image…",
    "元の画像をエクスポート…"
  ],
  "退出全屏": [
    "Exit fullscreen",
    "全画面表示を終了"
  ],
  "全屏": [
    "Fullscreen",
    "全画面表示"
  ],
  "切换媒体": [
    "Switch media",
    "メディアを切り替え"
  ],
  "上一项": [
    "Previous item",
    "前の項目"
  ],
  "下一项": [
    "Next item",
    "次の項目"
  ],
  "图片调整": [
    "Image adjustments",
    "画像の調整"
  ],
  "播放操作": [
    "Playback controls",
    "再生操作"
  ],
  "幻灯片操作": [
    "Slideshow controls",
    "スライドショー操作"
  ],
  "保存整理信息": [
    "Save organization metadata",
    "整理情報を保存"
  ],
  "更多操作": [
    "More actions",
    "その他の操作"
  ],
  "媒体查看器": [
    "Media viewer",
    "メディアビューアー"
  ],
  "回车切换全屏": [
    "Press Enter to toggle fullscreen",
    "Enterで全画面表示を切り替え"
  ],
  "无法解码或读取照片，请检查文件和目录后重试。": [
    "Unable to decode or read this photo. Check the file and directory, then retry.",
    "写真の読み取りやデコードができません。ファイルとディレクトリを確認して再試行してください。"
  ],
  "兼容预览生成或播放失败，请检查任务状态。": [
    "Compatible preview generation or playback failed. Check task status.",
    "互換プレビューの生成または再生に失敗しました。タスクの状態を確認してください。"
  ],
  "视频读取失败，请检查文件和目录后重试。": [
    "Unable to read this video. Check the file and directory, then retry.",
    "動画を読み取れません。ファイルとディレクトリを確認して再試行してください。"
  ],
  "本地字幕": [
    "Local subtitles",
    "ローカル字幕"
  ],
  "兼容准备已暂停，已交给系统默认播放器打开。": [
    "Compatible preview paused. Opened with the system’s default player.",
    "互換プレビューを一時停止し、システムの既定プレーヤーで開きました。"
  ],
  "正在准备兼容视频，关闭后暂停，再次打开继续…": [
    "Preparing compatible video; closing pauses it, reopening resumes…",
    "互換動画を準備中です。閉じると一時停止し、再び開くと再開します…"
  ],
  "继续准备": [
    "Continue preparing",
    "準備を続ける"
  ],
  "此视频准备较慢，建议使用其他播放器播放。": [
    "This video is taking a while. Consider using another player.",
    "この動画の準備には時間がかかっています。他のプレーヤーの使用をおすすめします。"
  ],
  "使用其他播放器打开": [
    "Open with another player",
    "他のプレーヤーで開く"
  ],
  "无相机信息": [
    "No camera information",
    "カメラ情報なし"
  ],
  "媒体暂时无法预览": [
    "Media preview unavailable",
    "メディアをプレビューできません"
  ],
  "打开原文件": [
    "Open original file",
    "元のファイルを開く"
  ],
  "生成兼容预览": [
    "Generate compatible preview",
    "互換プレビューを生成"
  ],
  "显示名称": [
    "Display name",
    "表示名"
  ],
  "原文件名": [
    "Original file name",
    "元のファイル名"
  ],
  "分辨率 / 体积": [
    "Resolution / Size",
    "解像度／サイズ"
  ],
  "收藏": [
    "Favorite",
    "お気に入り"
  ],
  "评分": [
    "Rating",
    "評価"
  ],
  "{0} 星": [
    "{0} stars",
    "{0} つ星"
  ],
  "未评分": [
    "Unrated",
    "未評価"
  ],
  "国家/地区代码": [
    "Country/region code",
    "国・地域コード"
  ],
  "省/州": [
    "State / Province",
    "都道府県・州"
  ],
  "城市": [
    "City",
    "市区町村"
  ],
  "正在读取…": [
    "Reading…",
    "読み込み中…"
  ],
  "幻灯片设置": [
    "Slideshow settings",
    "スライドショー設定"
  ],
  "显示日期分组标题": [
    "Show date group headings",
    "日付グループの見出しを表示"
  ],
  "叠加 EXIF 信息": [
    "Overlay EXIF information",
    "EXIF情報を重ねて表示"
  ],
  "背景音乐": [
    "Background music",
    "BGM"
  ],
  "未选择": [
    "Not selected",
    "未選択"
  ],
  "选择音乐": [
    "Choose music",
    "音楽を選択"
  ],
  "移除音乐": [
    "Remove music",
    "音楽を削除"
  ],
  "音乐音量": [
    "Music volume",
    "BGMの音量"
  ],
  "音乐循环播放，暂停幻灯片或播放视频时暂停音乐。": [
    "Music loops and pauses when the slideshow is paused or a video plays.",
    "音楽は繰り返し再生します。スライドショーの一時停止中や動画再生中は停止します。"
  ],
  "全屏显示器": [
    "Fullscreen display",
    "全画面表示するモニター"
  ],
  "选择显示器": [
    "Choose display",
    "モニターを選択"
  ],
  "主显示器 ·": [
    "Primary display ·",
    "メインモニター ·"
  ],
  "在此显示器全屏": [
    "Use this display for fullscreen",
    "このモニターで全画面表示"
  ],
  "关闭查看器后恢复原窗口位置。闲置播放可在常规设置中开启。": [
    "Closing the viewer restores the window position. Enable idle playback in general settings.",
    "ビューアーを閉じると元のウィンドウ位置に戻ります。アイドル時の再生は一般設定で有効にできます。"
  ],
  "正在读取完整播放列表…": [
    "Reading complete playlist…",
    "再生リスト全体を読み込み中…"
  ],
  "重试播放列表": [
    "Retry playlist",
    "再生リストを再読み込み"
  ],
  "仅旋转视图，不修改原文件": [
    "Rotate view only; does not change the original file",
    "表示だけを回転し、元のファイルは変更しません"
  ],
  "倍速": [
    "Speed",
    "再生速度"
  ],
  "画面": [
    "Display",
    "表示"
  ],
  "适应": [
    "Fit",
    "全体表示"
  ],
  "填充": [
    "Fill",
    "画面に合わせる"
  ],
  "加载字幕": [
    "Load subtitles",
    "字幕を読み込む"
  ],
  "继续": [
    "Resume",
    "再開"
  ],
  "暂停": [
    "Pause",
    "一時停止"
  ],
  "间隔": [
    "Interval",
    "間隔"
  ],
  "秒": [
    "seconds",
    "秒"
  ],
  "顺序播放": [
    "Sequential",
    "順番に再生"
  ],
  "随机播放": [
    "Shuffle",
    "ランダム再生"
  ],
  "淡入淡出": [
    "Fade",
    "フェード"
  ],
  "推拉": [
    "Pan and zoom",
    "パン＆ズーム"
  ],
  "随机转场": [
    "Random transition",
    "ランダムな切り替え"
  ],
  "无转场": [
    "No transition",
    "切り替え効果なし"
  ],
  "循环": [
    "Loop",
    "繰り返し"
  ],
  "无法解码这首音乐，请更换文件": [
    "Unable to decode this music file. Choose another.",
    "この音楽ファイルをデコードできません。別のファイルを選択してください"
  ],
  "位置信息已是最新，无需重新读取照片。": [
    "Location information is up to date; photos do not need to be read again.",
    "位置情報は最新です。写真を再読み込みする必要はありません。"
  ],
  "重复文件检测": [
    "Duplicate file detection",
    "重複ファイルの検出"
  ],
  "总项目": [
    "Total items",
    "合計項目数"
  ],
  "项 · 总大小": [
    "items · Total size",
    "項目 · 合計サイズ"
  ],
  "文件保留整理信息；到期按入站时的策略处理。": [
    "Organization metadata is kept. Expired items follow the policy saved when they entered the bin.",
    "整理情報を保持します。期限切れ時はごみ箱に入れた時点の設定に従います。"
  ],
  "隐藏项目和命中黑名单标签的项目，可在此找回。": [
    "Find hidden media and items hidden by tag rules here.",
    "手動やタグのルールで非表示になったメディアをここで確認できます。"
  ],
  "按文件内容核验，检测结果不会自动删除任何文件。": [
    "Compare file contents. Detection does not delete any files automatically.",
    "ファイルの内容を検証します。検出結果によってファイルが自動削除されることはありません。"
  ],
  "离线整理地点 · 只展示城市，不展示精确坐标。": [
    "Organize places offline · Cities only, no precise coordinates.",
    "オフラインで場所を整理 · 都市のみを表示し、正確な座標は表示しません。"
  ],
  "全部还原": [
    "Restore all",
    "すべて復元"
  ],
  "立即清空": [
    "Empty now",
    "今すぐ空にする"
  ],
  "查看无位置照片": [
    "View photos without locations",
    "位置情報のない写真を表示"
  ],
  "检查并更新地点信息，优先使用已保存的 GPS，不重新扫描整个图库": [
    "Check and update locations using saved GPS first; no full library rescan",
    "保存済みGPSを優先して位置情報を更新します。ライブラリ全体の再スキャンは行いません"
  ],
  "正在准备…": [
    "Preparing…",
    "準備中…"
  ],
  "更新足迹": [
    "Update places",
    "足跡を更新"
  ],
  "地点仅在足迹展示，不创建标签或相册；优先使用扫描时保存的位置{0}，已有元数据不重复读取原文件。": [
    "Locations appear only in Places; no tags or albums are created. Saved locations{0} are reused; original files with metadata are not read again.",
    "場所は足跡にのみ表示し、タグやアルバムは作成しません。保存済みの位置情報{0}を優先使用し、メタデータがある元のファイルは再読み込みしません。"
  ],
  "（待补全 {0} 张）": [
    " ({0} photos pending)",
    "（未取得 {0} 枚）"
  ],
  "取消未执行项": [
    "Cancel pending items",
    "未実行の項目をキャンセル"
  ],
  "已选": [
    "Selected",
    "選択済み"
  ],
  "取消单项隐藏": [
    "Unhide individual items",
    "個別の非表示を解除"
  ],
  "通过标签隐藏的媒体，可在标签页恢复关联媒体。": [
    "Media hidden by tags can be restored from the Tags page.",
    "タグで非表示になったメディアはタグ画面で解除できます。"
  ],
  "去过的国家": [
    "Countries visited",
    "訪れた国"
  ],
  "去过的城市": [
    "Cities visited",
    "訪れた都市"
  ],
  "地名数据来自 GeoNames（CC BY 4.0）；匹配为附近城市，可在媒体信息中修正地点。": [
    "Place names from GeoNames (CC BY 4.0). Matches are nearby cities; you can correct locations in media details.",
    "地名データ：GeoNames（CC BY 4.0）。近隣の都市を表示します。メディアの詳細から修正できます。"
  ],
  "旧版曾生成地点标签或相册，可清理这些自动分类，保留足迹。": [
    "Older versions created place tags or albums. Remove these automatic categories while keeping Places.",
    "旧バージョンで作成した場所タグやアルバムを整理できます。足跡は保持します。"
  ],
  "清理旧地点分类": [
    "Remove old place categories",
    "旧バージョンの場所分類を削除"
  ],
  "个文件 · 可节省": [
    "files · Potential savings",
    "ファイル · 削減可能"
  ],
  "清理": [
    "Clean up",
    "整理"
  ],
  "移除旧版自动生成的 {0} 个地点相册，检查 {1} 条自动标签关联并清理未被手动使用的关联及地点标签（检查 {2} 个）。原媒体、足迹位置及普通标签/相册保留；已被手动使用或被其他规则引用的标签会保留。": [
    "Remove {0} automatically generated place albums; check {1} automatic tag links and {2} place tags, removing unused ones. Original media, locations and regular tags/albums are kept. Manually used or referenced tags are kept.",
    "自動作成の場所アルバム {0} 件を削除し、自動タグ関連 {1} 件と場所タグ {2} 件を確認して未使用分を整理します。元のメディア、足跡、通常タグとアルバムは保持します。手動使用や他のルールで参照中のタグは保持します。"
  ],
  "旧地点分类已清理，足迹和原媒体保留。": [
    "Old place categories removed. Places and original media kept.",
    "古い場所分類を整理しました。足跡と元のメディアは保持しています。"
  ],
  "彻底删除": [
    "Delete permanently",
    "完全に削除"
  ],
  "继续下滑自动加载": [
    "Scroll down to load more",
    "下へスクロールしてさらに読み込み"
  ],
  "成功": [
    "Succeeded",
    "成功"
  ],
  "项 · 失败": [
    "items · Failed",
    "項目 · 失敗"
  ],
  "仅重试失败项": [
    "Retry failed items only",
    "失敗した項目のみ再試行"
  ],
  "回收站操作": [
    "Recycle bin actions",
    "ごみ箱の操作"
  ],
  "项 · Ctrl 点选 / Shift 连选": [
    "items · Ctrl to toggle / Shift for range",
    "項目 · Ctrlで個別選択／Shiftで範囲選択"
  ],
  "还原所选": [
    "Restore selected",
    "選択した項目を復元"
  ],
  "还原到其他目录": [
    "Restore to another directory",
    "別の場所に復元"
  ],
  "彻底删除所选": [
    "Permanently delete selected",
    "選択した項目を完全に削除"
  ],
  "未执行": [
    "Not processed",
    "未実行"
  ],
  "任务进度": [
    "Task progress",
    "タスクの進行状況"
  ],
  "· 任务详情": [
    "· Task details",
    "· タスクの詳細"
  ],
  "已切换到新缓存目录，正在清理已验证的旧副本。": [
    "Switched to the new cache directory; removing verified old copies.",
    "新しいキャッシュの場所に切り替えました。検証済みの古いコピーを削除中です。"
  ],
  "缓存已迁移，当前使用新缓存目录。": [
    "Cache migrated; using the new directory.",
    "キャッシュを移行しました。現在は新しい場所を使用しています。"
  ],
  "已取消迁移，继续使用原缓存目录。目标目录中的已复制副本可在下次迁移时复用。": [
    "Migration cancelled; using the original cache. Copies already at the destination can be reused next time.",
    "移行をキャンセルし、元のキャッシュを使用しています。移動先にコピー済みのファイルは次回再利用できます。"
  ],
  "切换前取消会继续使用原缓存目录。迁移时新的预览缓存请求等待，切换后继续。": [
    "Cancelling before the switch keeps the original cache. New preview requests wait during migration and resume afterward.",
    "切り替え前のキャンセル時は元のキャッシュを使用します。移行中の新しいプレビュー要求は待機し、切り替え後に再開します。"
  ],
  "取消只停止未完成部分，保留已完成结果，不自动回退。": [
    "Cancellation stops only unfinished work. Completed results are kept, with no automatic rollback.",
    "キャンセルは未完了分だけを停止します。処理済みの結果は保持し、自動で元には戻しません。"
  ],
  "任务编号：": [
    "Task ID:",
    "タスクID："
  ],
  "创建：": [
    "Created:",
    "作成："
  ],
  "更新：": [
    "Updated:",
    "更新："
  ],
  "目录标签规则": [
    "Directory tag rules",
    "ディレクトリタグのルール"
  ],
  "条": [
    "rules",
    "件"
  ],
  "取消或暂停只停止当前整理，已保存的规则仍对新增媒体生效。": [
    "Pausing or cancelling stops only this run; saved rules still apply to new media.",
    "一時停止やキャンセルは今回の処理だけを停止します。保存済みルールは新しいメディアに引き続き適用されます。"
  ],
  "缓存迁移总进度": [
    "Overall cache migration progress",
    "キャッシュ移行全体の進捗"
  ],
  "已复制并校验": [
    "Copied and verified",
    "コピー・検証済み"
  ],
  "完成大小": [
    "Completed size",
    "処理済みサイズ"
  ],
  "校验后速度": [
    "Verified transfer speed",
    "検証後の転送速度"
  ],
  " · 预计还需 {0}": [
    " · About {0} remaining",
    " · 残り約 {0}"
  ],
  "小时": [
    "hours",
    "時間"
  ],
  "分钟": [
    "minutes",
    "分"
  ],
  "正在安全结束当前文件，未执行项已停止排队…": [
    "Safely finishing the current file; pending items are no longer queued…",
    "現在のファイルを安全に終了中です。未実行分の追加は停止しています…"
  ],
  "· 已跳过": [
    "· Skipped",
    "· スキップ"
  ],
  "· 失败": [
    "· Failed",
    "· 失敗"
  ],
  "· 未执行": [
    "· Not processed",
    "· 未実行"
  ],
  "处理文件明细": [
    "File processing details",
    "処理したファイルの詳細"
  ],
  "旧记录未保存大小": [
    "Size not saved in old record",
    "旧記録にサイズなし"
  ],
  "文件路径：": [
    "File path:",
    "ファイルのパス："
  ],
  "旧记录未保存路径": [
    "Path not saved in old record",
    "旧記録にパスなし"
  ],
  "输出位置：": [
    "Output location:",
    "出力先："
  ],
  "该任务没有保存逐文件明细；旧记录无法补录当时的文件信息。": [
    "No per-file details were saved. File information from old tasks cannot be recovered.",
    "ファイルごとの詳細が保存されていません。古いタスクの実行当時のファイル情報は復元できません。"
  ],
  "项 · 每页": [
    "items · Per page",
    "項目 · 1ページ"
  ],
  "上一页明细": [
    "Previous details page",
    "詳細の前のページ"
  ],
  "下一页明细": [
    "Next details page",
    "詳細の次のページ"
  ],
  "取消迁移": [
    "Cancel migration",
    "移行をキャンセル"
  ],
  "正在暂停…": [
    "Pausing…",
    "一時停止中…"
  ],
  "正在取消…": [
    "Cancelling…",
    "キャンセル中…"
  ],
  "取消任务": [
    "Cancel task",
    "タスクをキャンセル"
  ],
  "继续整理": [
    "Resume organizing",
    "整理を再開"
  ],
  "继续未执行项": [
    "Resume pending items",
    "未実行分を再開"
  ],
  "重新整理": [
    "Run again",
    "再実行"
  ],
  "后台运行": [
    "Run in background",
    "バックグラウンドで実行"
  ],
  " {0} 个项目": [
    " {0} items",
    " {0} 項目"
  ],
  "写入新副本，不修改图库原文件。": [
    "Write new copies; original library files are unchanged.",
    "新しいコピーを書き出します。ライブラリの元ファイルは変更しません。"
  ],
  "导出到": [
    "Export to",
    "エクスポート先"
  ],
  "浏览…": [
    "Browse…",
    "参照…"
  ],
  "文件命名": [
    "File naming",
    "ファイル名の付け方"
  ],
  "保留原文件名": [
    "Keep original names",
    "元のファイル名を保持"
  ],
  "按拍摄时间重命名": [
    "Rename by capture time",
    "撮影日時で名前を付ける"
  ],
  "自定义前缀 + 序号": [
    "Custom prefix + Number",
    "指定の接頭辞＋連番"
  ],
  "文件名前缀": [
    "File name prefix",
    "ファイル名の接頭辞"
  ],
  "子文件夹": [
    "Subfolders",
    "子フォルダー"
  ],
  "不分子文件夹": [
    "No subfolders",
    "子フォルダーなし"
  ],
  "按日期": [
    "By date",
    "日付ごと"
  ],
  "按相册": [
    "By album",
    "アルバムごと"
  ],
  "整册导出使用相册名；多选媒体使用关联的首个普通相册，未加入相册的项目放入“未分类”。": [
    "Album exports use the album name. Selected media use their first regular album; items without an album go into “Uncategorized”.",
    "アルバム全体の出力はアルバム名を使用します。複数メディアの場合は最初の通常アルバムを使い、未所属の項目は「未分類」に保存します。"
  ],
  "导出脱敏副本，清除 GPS": [
    "Export privacy-safe copies without GPS",
    "GPS情報を除いたコピーを出力"
  ],
  "同时导出 XMP 侧车（标签和评分）": [
    "Also export XMP sidecars (tags and ratings)",
    "XMPサイドカーも出力（タグと評価）"
  ],
  "关闭任务面板后打开目标文件夹": [
    "Open destination folder after closing the task panel",
    "タスク画面を閉じた後に出力先を開く"
  ],
  "复制原文件或拖出可能保留 EXIF。暂不支持安全脱敏的格式会报告失败，不会交付含 GPS 的原件。": [
    "Copying or dragging originals may retain EXIF. Formats without safe GPS removal are reported as failures; originals with GPS are not exported instead.",
    "元ファイルのコピーやドラッグではEXIFが残る場合があります。GPSを安全に除去できない形式は失敗として報告し、GPS付きの元ファイルを代わりに出力することはありません。"
  ],
  "已取消，未执行删除": [
    "Cancelled; no files deleted",
    "キャンセルしました。ファイルは削除していません"
  ],
  "从图库删除": [
    "Delete from library",
    "ライブラリから削除"
  ],
  "{0} 项 · {1} · 涉及 {2} 个相册": [
    "{0} items · {1} · Affects {2} albums",
    "{0} 項目 · {1} · 対象アルバム {2} 件"
  ],
  "正在核对影响范围…": [
    "Checking affected items…",
    "影響範囲を確認中…"
  ],
  "删除目的地": [
    "Deletion destination",
    "削除先"
  ],
  "软件回收站 · 可恢复": [
    "App recycle bin · Recoverable",
    "ソフトのごみ箱 · 復元可能"
  ],
  "Windows 回收站": [
    "Windows Recycle Bin",
    "Windowsのごみ箱"
  ],
  "永久删除 · 无法还原": [
    "Permanent deletion · Not recoverable",
    "完全に削除 · 復元不可"
  ],
  "文件移入软件回收站，并保留标签、评分和相册信息。": [
    "Move files to the app recycle bin, keeping tags, ratings and album information.",
    "ソフトのごみ箱へ移動し、タグ、評価、アルバム情報を保持します。"
  ],
  "文件交给 Windows 回收站；系统不支持时会保留原文件。": [
    "Send files to the Windows Recycle Bin. If unsupported, keep the originals.",
    "Windowsのごみ箱へ移動します。システムが対応していない場合は元のファイルを保持します。"
  ],
  "文件将从磁盘彻底删除，不经过回收站。": [
    "Files are removed from disk permanently without using the recycle bin.",
    "ごみ箱を使わず、ディスクから完全に削除します。"
  ],
  "请再次确认：永久删除无法还原。": [
    "Please confirm again: permanent deletion cannot be undone.",
    "再度ご確認ください。完全な削除は取り消せません。"
  ],
  "正在取消，当前文件处理完成后停止": [
    "Cancelling; stopping after the current file finishes",
    "キャンセル中です。現在のファイル処理が終わり次第停止します"
  ],
  "确认永久删除": [
    "Confirm permanent deletion",
    "完全な削除を確認"
  ],
  "项 · 失败/未执行": [
    "items · Failed / Not processed",
    "項目 · 失敗／未実行"
  ],
  "显示更多失败明细": [
    "Show more failure details",
    "失敗の詳細をさらに表示"
  ],
  "不过期": [
    "Never expires",
    "期限なし"
  ],
  "剩余 {0} 天": [
    "{0} days remaining",
    "残り {0} 日"
  ],
  "已到期": [
    "Expired",
    "期限切れ"
  ],
  "清理任务历史": [
    "Clear task history",
    "タスク履歴を消去"
  ],
  "默认清理已完成任务（": [
    "Clear completed tasks by default (",
    "既定では完了タスクを消去（"
  ],
  "条）": [
    "records)",
    "件）"
  ],
  "同时清理已取消任务（": [
    "Also clear cancelled tasks (",
    "キャンセル済みタスクも消去（"
  ],
  "同时清理失败任务（": [
    "Also clear failed tasks (",
    "失敗したタスクも消去（"
  ],
  "同时清理待处理和已暂停任务（": [
    "Also clear pending and paused tasks (",
    "未処理・一時停止中のタスクも消去（"
  ],
  "此选项会清理当前未执行或已暂停的任务记录；正在运行和仍在队列中的任务会保留。不会删除媒体文件、缩略图、标签或相册，也不会撤销已完成操作。清理后的兼容视频任务以后仍可重新生成。": [
    "This clears records for tasks that have not started or are paused. Running tasks and tasks still in the queue are kept. Media, thumbnails, tags, albums and completed work are unaffected. A cleared compatible-video task can be generated again later.",
    "未実行または一時停止中のタスク記録を消去します。実行中またはキュー内のタスクは保持します。メディア、サムネイル、タグ、アルバム、完了済みの操作には影響しません。消去した互換動画タスクは後から再生成できます。"
  ],
  "本次将清理": [
    "This will clear",
    "今回消去する数"
  ],
  "条任务记录及其明细。清理后无法查看或恢复这些任务记录。": [
    "task records and their details. Cleared records cannot be viewed or restored.",
    "件のタスク履歴と詳細。消去後は確認や復元ができません。"
  ],
  "保留处理中、等待中和已暂停的任务。不会删除媒体文件、缩略图、标签或相册，也不撤销已完成操作。": [
    "Active, queued and paused tasks are kept. No media, thumbnails, tags or albums are deleted; completed actions are not undone.",
    "処理中、待機中、一時停止中のタスクは保持します。メディア、サムネイル、タグ、アルバムは削除せず、処理済みの操作も取り消しません。"
  ],
  "正在统计任务历史…": [
    "Counting task history…",
    "タスク履歴を集計中…"
  ],
  "正在清理…": [
    "Cleaning…",
    "消去中…"
  ],
  "确认清理": [
    "Confirm cleanup",
    "消去を確認"
  ],
  "整理与文件设置": [
    "Organization and files",
    "整理とファイル設定"
  ],
  "界面动画": [
    "Interface animations",
    "画面のアニメーション"
  ],
  "未设置时跟随系统动画设置；手动开启后优先使用软件动画。关闭可停用悬停放大、视图切换与缩放过渡，适合大图库或性能较低的电脑；即时生效并记忆。": [
    "Follows the system setting by default; manual settings take priority. Disable to stop hover zoom and view/size transitions on large libraries or slower computers. Changes apply immediately and are remembered.",
    "未設定の場合はシステムの設定に従い、手動設定を優先します。大きなライブラリや低速なPCではオフにすると、ホバー拡大や表示切り替え・サイズ変更のアニメーションを停止できます。すぐに反映し、設定を保存します。"
  ],
  "图库过渡帧率": [
    "Library animation frame rate",
    "ライブラリのアニメーション頻度"
  ],
  "丝滑 · 连续动画": [
    "Smooth · Continuous animation",
    "滑らか · 連続アニメーション"
  ],
  "节能 · 30 FPS": [
    "Power saving · 30 FPS",
    "省電力 · 30 FPS"
  ],
  "缩放与换行采用连续弹簧动画，连续拖动会自然衔接，默认跟随屏幕刷新率；节能模式降低动画采样频率。关闭界面动画可减少开销。": [
    "Resizing and reflow use continuous spring animations that follow dragging smoothly, at the display refresh rate by default. Power saving reduces sampling. Disable animations to reduce resource use.",
    "サイズ変更と並び替えには、ドラッグに自然につながるスプリングアニメーションを使用します。既定では画面のリフレッシュレートに従い、省電力では頻度を下げます。オフにすると負荷を減らせます。"
  ],
  "GIF 自动播放文件大小上限": [
    "GIF autoplay file size limit",
    "GIF自動再生のファイルサイズ上限"
  ],
  "不限制": [
    "Unlimited",
    "制限なし"
  ],
  "GIF 同时自动播放数量": [
    "Simultaneous GIF autoplay limit",
    "GIFの同時自動再生数"
  ],
  "仅自动播放可见范围内符合限制的动图；默认 2 MB、8 个。设置即时生效并记忆。选择“不限制大小”可解除文件大小与单项内存预算；选择“不限制数量”可解除数量与总内存预算。两项均不限制时，自动播放当前可见且可解码的动图，离开可见范围后停止。": [
    "Only visible animations within the limits autoplay; defaults are 2 MB and 8 items. Changes apply immediately and are saved. Unlimited size removes per-file size/memory budgets; unlimited count removes count/total memory budgets. With both unlimited, all visible decodable animations play and stop when out of view.",
    "表示範囲内で制限を満たす動画像のみ自動再生します。既定は2 MB・8件です。設定は即時反映・保存されます。サイズ無制限ではファイル単位の制限を、数量無制限では数量・合計メモリ制限を解除します。両方無制限の場合、表示中の再生可能な動画像をすべて再生し、画面外では停止します。"
  ],
  "默认删除方式": [
    "Default deletion method",
    "既定の削除方法"
  ],
  "软件回收站": [
    "App recycle bin",
    "ソフトのごみ箱"
  ],
  "永久删除（每次二次确认）": [
    "Permanent deletion (confirm each time)",
    "完全に削除（毎回確認）"
  ],
  "软件回收站保留期": [
    "App recycle bin retention",
    "ソフトのごみ箱の保管期間"
  ],
  "7 天": [
    "7 days",
    "7日"
  ],
  "30 天": [
    "30 days",
    "30日"
  ],
  "90 天": [
    "90 days",
    "90日"
  ],
  "不自动清理": [
    "No automatic cleanup",
    "自動消去しない"
  ],
  "到期处置": [
    "When items expire",
    "期限切れ時の処理"
  ],
  "移入 Windows 回收站": [
    "Move to Windows Recycle Bin",
    "Windowsのごみ箱へ移動"
  ],
  "同步 Windows 隐藏属性": [
    "Sync Windows hidden attribute",
    "Windowsの隠し属性を同期"
  ],
  "应用置前闲置时播放幻灯片": [
    "Start slideshow when idle in foreground",
    "前面でアイドル時にスライドショーを開始"
  ],
  "5 分钟": [
    "5 minutes",
    "5分"
  ],
  "10 分钟": [
    "10 minutes",
    "10分"
  ],
  "30 分钟": [
    "30 minutes",
    "30分"
  ],
  "闲置播放仅在 Lumina 位于前台、未打开弹窗且没有选中项时启动；移动鼠标或按键退出，视频静音播放。": [
    "Idle playback starts only while Lumina is in front, with no dialog or selection. Move the mouse or press a key to exit. Videos are muted.",
    "Luminaが前面にあり、ダイアログや選択項目がない場合のみ開始します。マウス移動やキー入力で終了し、動画はミュートで再生します。"
  ],
  "默认仅在软件中隐藏；开启后，手动隐藏、标签规则和单张显示例外会在后台同步原文件的 Windows 隐藏属性，也会补齐已有隐藏项目。恢复时保留其他属性；普通标签编辑未改变隐藏状态时不创建同步任务。": [
    "Hiding affects only this app by default. When enabled, manual hiding, tag rules and per-item exceptions sync Windows hidden attributes in the background, including existing hidden items. Other attributes are preserved. Regular tag edits that do not change visibility create no sync task.",
    "既定ではソフト内のみで非表示にします。有効にすると、手動設定、タグのルール、個別の例外に応じてWindowsの隠し属性をバックグラウンドで同期し、既存項目にも反映します。他の属性は保持します。表示状態が変わらない通常のタグ編集では同期タスクを作成しません。"
  ],
  "保留期和到期处置仅应用于之后移入的条目；已入站条目保留原策略。存在选区或正在查看的项目时，后台到期清理会延后。": [
    "Retention and expiry settings apply only to newly deleted items. Existing items retain their policy. Automatic expiry cleanup waits while items are selected or being viewed.",
    "保管期間と期限切れ処理の設定は、今後ごみ箱に入る項目にのみ適用します。既存の項目は元の設定を保持します。選択中や閲覧中の項目がある間、自動消去を延期します。"
  ],
  "保存设置": [
    "Save settings",
    "設定を保存"
  ],
  "已保存": [
    "Saved",
    "保存しました"
  ],
  "兼容视频预览": [
    "Compatible video preview",
    "互換動画プレビュー"
  ],
  "相似照片检测": [
    "Similar photo detection",
    "類似写真の検出"
  ],
  "批量标签": [
    "Batch tags",
    "タグの一括編集"
  ],
  "批量删除": [
    "Batch deletion",
    "一括削除"
  ],
  "批量还原": [
    "Batch restore",
    "一括復元"
  ],
  "批量隐藏状态": [
    "Batch visibility",
    "非表示状態の一括変更"
  ],
  "重启后可恢复扫描及整理任务；已成功项目不会重复执行。取消只停止未完成部分，保留已完成结果，不自动回退。": [
    "Scan and organization tasks can resume after restart; successful items are not repeated. Cancellation stops unfinished work, keeps results and does not roll back.",
    "再起動後もスキャンや整理を再開でき、成功済みの項目は再処理しません。キャンセルは未完了分のみ停止し、処理済みの結果は元に戻しません。"
  ],
  "状态": [
    "Status",
    "状態"
  ],
  "任务状态筛选": [
    "Filter task status",
    "タスクの状態で絞り込み"
  ],
  "全部（待处理优先）": [
    "All (pending first)",
    "すべて（未処理を優先）"
  ],
  "待处理": [
    "Pending",
    "未処理"
  ],
  "刷新任务": [
    "Refresh tasks",
    "タスクを更新"
  ],
  "{0} 个任务未能重启，请查看原因": [
    "{0} tasks could not restart. Check their details.",
    "{0} 件のタスクを再開できませんでした。原因を確認してください"
  ],
  "全部重试": [
    "Retry all",
    "すべて再試行"
  ],
  "包含处理中、等待中和已暂停的任务。": [
    "Includes processing, queued and paused tasks.",
    "処理中、待機中、一時停止中のタスクを含みます。"
  ],
  "创建于": [
    "Created",
    "作成日時"
  ],
  "恢复": [
    "Resume",
    "再開"
  ],
  "重试失败项": [
    "Retry failed items",
    "失敗した項目を再試行"
  ],
  "重试兼容预览": [
    "Retry compatible preview",
    "互換プレビューを再試行"
  ],
  "正在读取任务…": [
    "Reading tasks…",
    "タスクを読み込み中…"
  ],
  "暂无": [
    "No",
    "なし："
  ],
  "条 · 每页 5 条": [
    "records · 5 per page",
    "件 · 1ページ5件"
  ],
  "任务状态侧栏": [
    "Task status sidebar",
    "タスク状態のサイドパネル"
  ],
  "关闭任务状态": [
    "Close task status",
    "タスクの状態を閉じる"
  ],
  "删除搜索条件 {0}": [
    "Remove search filter {0}",
    "検索条件 {0} を削除"
  ],
  "搜索后缀 .{0}": [
    "Search extension .{0}",
    "拡張子 .{0} を検索"
  ],
  "搜索类型": [
    "Search type",
    "検索の種類"
  ],
  "排除": [
    "Exclude",
    "除外"
  ],
  "{0}条件": [
    "{0} condition",
    "{0}の条件"
  ],
  "管理排除项": [
    "Manage exclusions",
    "除外項目を管理"
  ],
  "当前排除": [
    "Currently excluded",
    "現在の除外数"
  ],
  "恢复只解除本相册的排除。媒体仍需符合当前标签规则；隐藏、停用目录或回收站中的媒体不会显示。": [
    "Restoring removes only this album’s exclusion. Media must still match current tag rules; hidden items, disabled directories and recycle-bin items remain excluded.",
    "復元すると、このアルバムでの除外のみ解除します。現在のタグ条件に合う必要があり、非表示、無効なディレクトリ、ごみ箱のメディアは表示しません。"
  ],
  "选择 {0}": [
    "Select {0}",
    "{0} を選択"
  ],
  "已不在图库中": [
    "No longer in the library",
    "ライブラリに存在しません"
  ],
  "当前隐藏或不可用": [
    "Currently hidden or unavailable",
    "現在非表示または利用不可"
  ],
  "没有排除项": [
    "No excluded items",
    "除外項目はありません"
  ],
  "恢复全部": [
    "Restore all",
    "すべて復元"
  ],
  "恢复选中": [
    "Restore selected",
    "選択した項目を復元"
  ],
  "正在全量核对索引和缓存，请稍候…": [
    "Checking all index entries and caches. Please wait…",
    "登録情報とキャッシュ全体を確認しています。お待ちください…"
  ],
  "正在读取存储统计…": [
    "Reading storage statistics…",
    "ストレージ統計を読み込み中…"
  ],
  "已完成全量校准": [
    "Full reconciliation complete",
    "全体の確認が完了しました"
  ],
  "已读取已保存的统计": [
    "Saved statistics loaded",
    "保存済み統計を読み込みました"
  ],
  "计算未完成，请重试": [
    "Calculation incomplete. Try again.",
    "計算が完了しませんでした。再試行してください"
  ],
  "正在核对可清理的缓存，请稍候…": [
    "Checking cleanable caches. Please wait…",
    "消去可能なキャッシュを確認しています。お待ちください…"
  ],
  "全部缓存": [
    "All cache",
    "すべてのキャッシュ"
  ],
  "无用缓存": [
    "Unused cache",
    "不要なキャッシュ"
  ],
  "格式": [
    "Format",
    "形式"
  ],
  "年份": [
    "Year",
    "年"
  ],
  "当前没有可清理的缓存": [
    "No cleanable cache found",
    "消去可能なキャッシュはありません"
  ],
  "缓存清理{0} · 已清理 {1} 个 · 释放 {2}{3}": [
    "Cache cleanup {0} · {1} files removed · Freed {2}{3}",
    "キャッシュ整理{0} · {1} ファイルを削除 · 解放 {2}{3}"
  ],
  "结束": [
    "Finished",
    "終了"
  ],
  " · {0} 个已跳过或失败": [
    " · {0} skipped or failed",
    " · {0} 件をスキップまたは失敗"
  ],
  "正在后台清理缓存 · {0}/{1} 个": [
    "Cleaning cache in background · {0}/{1} files",
    "バックグラウンドでキャッシュを整理中 · {0}/{1} 件"
  ],
  "原文件": [
    "Original files",
    "元のファイル"
  ],
  "· 缓存": [
    "· Cache",
    "· キャッシュ"
  ],
  "索引与缓存": [
    "Index and cache",
    "登録情報とキャッシュ"
  ],
  "存储分布": [
    "Storage distribution",
    "ストレージの内訳"
  ],
  "全量核对磁盘，校准软件外新增或删除的缓存": [
    "Check disk to reconcile caches added or removed outside the app",
    "ソフト外で追加・削除されたキャッシュをディスク全体で確認"
  ],
  "正在计算…": [
    "Calculating…",
    "計算中…"
  ],
  "计算索引与缓存": [
    "Calculate index and cache",
    "登録情報とキャッシュを計算"
  ],
  "清理无用缓存": [
    "Clear unused cache",
    "不要なキャッシュを消去"
  ],
  "清理全部缓存": [
    "Clear all cache",
    "キャッシュをすべて消去"
  ],
  "索引与数据库": [
    "Index and database",
    "登録情報とデータベース"
  ],
  "缓存占用": [
    "Cache usage",
    "キャッシュ使用量"
  ],
  "个 ·": [
    "files ·",
    "件 ·"
  ],
  "· 图片预览": [
    "· Image previews",
    "· 画像プレビュー"
  ],
  "· 视频兼容缓存": [
    "· Compatible video cache",
    "· 互換動画キャッシュ"
  ],
  " · 其他 {0}": [
    " · Other {0}",
    " · その他 {0}"
  ],
  "统计自动保存，生成、删除和迁移缓存时增量更新；目录扫描完成后重新判断无用缓存。软件外的变化可点击“计算索引与缓存”全量校准。无用缓存包含旧版本、确认缺失媒体及无关联的再生缓存；隐藏、停用目录及回收站中仍有效的缓存保留。“清理全部缓存”也会清除有效再生缓存，浏览时重新生成。": [
    "Statistics are saved and updated incrementally as caches are generated, deleted or moved. Directory scans recheck unused caches. Use “Calculate index and cache” for external changes. Unused caches include old, missing-media and unlinked generated files. Valid caches for hidden, disabled or recycled media are kept. Clearing all also removes valid generated caches; browsing regenerates them.",
    "統計は保存され、キャッシュ生成・削除・移動時に差分更新します。ディレクトリのスキャン後に不要分を再判定します。ソフト外の変更は「登録情報とキャッシュを計算」で確認できます。旧版や欠損メディア、関連のない生成キャッシュが不要分です。非表示・無効・ごみ箱の有効キャッシュは保持します。全消去では有効分も削除し、次の閲覧時に再生成します。"
  ],
  "未能关联到当前媒体的缓存": [
    "Cache not linked to current media",
    "現在のメディアに関連付けられていないキャッシュ"
  ],
  "，单独计入总缓存，不重复分配到格式或年份。": [
    ", counted separately in total cache, not duplicated across formats or years.",
    "は合計に別計上し、形式別や年別には重複して計上しません。"
  ],
  "按格式": [
    "By format",
    "形式別"
  ],
  "按年份": [
    "By year",
    "年別"
  ],
  "近 30 天新增": [
    "Added in the last 30 days",
    "過去30日間の追加"
  ],
  "清理{0}：{1} 个缓存文件，约 {2}。原媒体、索引、标签和相册保留；之后浏览时按需重新生成。正在生成、被占用或已经变化的文件会跳过。": [
    "Clear {0}: {1} cache files, about {2}. Original media, index, tags and albums are kept. Caches regenerate on demand. Busy, changed or generating files are skipped.",
    "{0}を消去：{1} 件、約 {2}。元のメディア、登録情報、タグ、アルバムは保持します。必要に応じて再生成し、使用中・変更済み・生成中のファイルはスキップします。"
  ],
  "确认清理缓存": [
    "Confirm cache cleanup",
    "キャッシュの消去を確認"
  ],
  "缓存清理已加入后台任务": [
    "Cache cleanup queued in the background",
    "キャッシュ整理をバックグラウンドのキューに追加しました"
  ],
  "标签引用已变化，请刷新后重试": [
    "Tag references changed. Refresh and try again.",
    "タグの参照が変わりました。更新して再試行してください"
  ],
  "目录标签的层级请在目录设置中修改": [
    "Change directory tag hierarchy in directory settings",
    "ディレクトリタグの階層はディレクトリ設定で変更してください"
  ],
  "目标标签已变化，请重新拖动": [
    "The target tag changed. Drag again.",
    "移動先のタグが変わりました。もう一度ドラッグしてください"
  ],
  "目录标签和普通标签不能建立父子关系": [
    "Directory and regular tags cannot have parent-child relationships",
    "ディレクトリタグと通常タグを親子関係にはできません"
  ],
  "输入新标签": [
    "Enter a new tag",
    "新しいタグを入力"
  ],
  "标签名称": [
    "Tag name",
    "タグ名"
  ],
  "{0}的子标签": [
    "Child tags of {0}",
    "{0} の子タグ"
  ],
  "暂无子标签": [
    "No child tags",
    "子タグはありません"
  ],
  "＋ 新增子标签": [
    "＋ Add child tag",
    "＋ 子タグを追加"
  ],
  "（已到第5级）": [
    "(Level 5 reached)",
    "（最大5階層に達しています）"
  ],
  "新建标签": [
    "New tag",
    "新規タグ"
  ],
  "中文名 / 标签名称": [
    "Chinese / Tag name",
    "中国語名／タグ名"
  ],
  "英文名": [
    "English name",
    "英語名"
  ],
  "手动填写英文名": [
    "Enter an English name manually",
    "英語名を手動入力"
  ],
  "将引用已有标签「": [
    "Reference existing tag “",
    "既存タグ「"
  ],
  "」，保留其现有名称、媒体和其他父标签；不会重复创建标签。": [
    "”, keeping its name, media and other parents. No duplicate tag is created.",
    "」を参照し、名前、メディア、他の親タグを保持します。重複するタグは作成しません。"
  ],
  "▱ 目录标签 · 层级由目录设置管理": [
    "▱ Directory tag · Hierarchy managed in directory settings",
    "▱ ディレクトリタグ · 階層はディレクトリ設定で管理"
  ],
  "父标签（可多选）": [
    "Parent tags (multiple)",
    "親タグ（複数選択可）"
  ],
  "已选择 {0} 个父标签": [
    "{0} parent tags selected",
    "{0} 個の親タグを選択"
  ],
  "未选择父标签，作为顶级标签显示。": [
    "No parent selected; shown as a top-level tag.",
    "親タグが未選択のため、最上位のタグとして表示します。"
  ],
  "搜索父标签": [
    "Search parent tags",
    "親タグを検索"
  ],
  "搜索父标签…": [
    "Search parent tags…",
    "親タグを検索…"
  ],
  "父标签 {0}": [
    "Parent tag {0}",
    "親タグ {0}"
  ],
  "没有匹配的父标签": [
    "No matching parent tags",
    "一致する親タグがありません"
  ],
  "同一标签只保存一份，可被多个父标签引用，也可拥有子标签。最多 5 级，不能循环引用。添加子标签时自动包含所有祖先标签。": [
    "Each tag is stored once and may have multiple parents and children. Up to 5 levels; circular references are not allowed. Adding a child tag includes all ancestor tags.",
    "タグは1件のみ保存し、複数の親や子を持つことができます。最大5階層で、循環参照はできません。子タグの追加時はすべての祖先タグも含みます。"
  ],
  "添加引用": [
    "Add reference",
    "参照を追加"
  ],
  "删除标签": [
    "Delete tag",
    "タグを削除"
  ],
  "删除标签 ·": [
    "Delete tag ·",
    "タグを削除 ·"
  ],
  "删除引用": [
    "Delete reference",
    "参照を削除"
  ],
  "要删除的引用": [
    "Reference to delete",
    "削除する参照"
  ],
  "顶级标签 →": [
    "Top level →",
    "最上位 →"
  ],
  "只解除所选父子关系，标签本身、直接关联的媒体和其他引用保留。继承的祖先标签会重新计算；若没有其他父标签，此标签会成为顶级标签。": [
    "Remove only the selected relationship. Keep the tag, its directly linked media and other references. Inherited ancestors are recalculated; with no other parent, the tag becomes top-level.",
    "選択した親子関係だけを解除します。タグ、直接関連するメディア、他の参照は保持します。祖先タグを再計算し、他の親がなければ最上位に移動します。"
  ],
  "顶级标签没有可删除的父标签引用。": [
    "Top-level tags have no parent reference to delete.",
    "最上位のタグには削除できる親参照がありません。"
  ],
  "删除整个标签": [
    "Delete entire tag",
    "タグ全体を削除"
  ],
  "将从所有位置删除「": [
    "Remove from every location “",
    "すべての場所から削除するタグ「"
  ],
  "」及其": [
    "” and its",
    "」と、その"
  ],
  "个父标签引用，解除": [
    "parent references, removing this tag from",
    "件の親参照を削除し、"
  ],
  "项媒体的该标签关联。原文件与相册保留。": [
    "media items. Original files and albums are kept.",
    "項目のメディアからタグを外します。元ファイルとアルバムは保持します。"
  ],
  "默认保留子标签并上移一级；共享子标签的其他引用保留。": [
    "Children are kept and moved up by default; shared children retain their other references.",
    "既定では子タグを保持して1階層上へ移動します。共有されている子タグの他の参照は保持します。"
  ],
  "同时删除本分支独有的": [
    "Also delete this branch’s exclusive",
    "この分岐だけに属する"
  ],
  "个子标签": [
    "child tags",
    "個の子タグも削除"
  ],
  "个后代标签由其他分支共享，会继续保留。": [
    "descendant tags are shared with other branches and will be kept.",
    "個の子孫タグは他の分岐と共有されているため保持します。"
  ],
  "涉及": [
    "Affects",
    "影響する数"
  ],
  "个智能相册，规则将移除被删除的标签并重新匹配。": [
    "smart albums. Deleted tags are removed from rules and results are updated.",
    "件のスマートアルバム。削除したタグを条件から外して再計算します。"
  ],
  "标签属性": [
    "Tag properties",
    "タグのプロパティ"
  ],
  "标签属性 ·": [
    "Tag properties ·",
    "タグのプロパティ ·"
  ],
  "颜色": [
    "Color",
    "色"
  ],
  "固定颜色": [
    "Preset colors",
    "プリセットの色"
  ],
  "选择{0}": [
    "Choose {0}",
    "{0} を選択"
  ],
  "自定义颜色": [
    "Custom color",
    "カスタムカラー"
  ],
  "选择自定义颜色": [
    "Choose custom color",
    "カスタムカラーを選択"
  ],
  "别名（逗号分隔）": [
    "Aliases (comma-separated)",
    "別名（カンマ区切り）"
  ],
  "隐藏标签关联媒体": [
    "Hide media linked to this tag",
    "このタグに関連するメディアを非表示"
  ],
  "关联媒体会从图库、相册、搜索和足迹隐藏。取消勾选并保存后恢复显示；单独隐藏的媒体仍保持隐藏。开启同步 Windows 隐藏时，在后台同步文件属性，可在任务状态查看；隐藏不会加密文件。": [
    "Linked media are hidden from the library, albums, search and Places. Uncheck and save to restore them; manually hidden media remain hidden. If Windows hidden sync is enabled, file attributes sync in the background and progress appears in tasks. Hiding does not encrypt files.",
    "関連メディアをライブラリ、アルバム、検索、足跡で非表示にします。チェックを外して保存すると表示を戻しますが、手動で非表示のメディアはそのままです。Windows属性の同期が有効ならバックグラウンドで同期し、タスクで進捗を確認できます。非表示は暗号化ではありません。"
  ],
  "合并标签前确认": [
    "Confirm tag merge",
    "タグの統合を確認"
  ],
  "将「": [
    "Merge “",
    "統合元「"
  ],
  "」合并到：": [
    "” into:",
    "」の統合先："
  ],
  "目标标签": [
    "Target tag",
    "統合先のタグ"
  ],
  "没有可合并的同类型标签。": [
    "No tags of the same type available to merge.",
    "統合できる同じ種類のタグがありません。"
  ],
  "受影响媒体：": [
    "Affected media:",
    "対象メディア："
  ],
  "受影响智能相册：": [
    "Affected smart albums:",
    "対象スマートアルバム："
  ],
  "合并会产生包含/排除冲突，请先修正智能相册规则。": [
    "Merging would cause include/exclude conflicts. Fix the smart album rules first.",
    "統合すると含む条件と除外条件が競合します。先にスマートアルバムの条件を修正してください。"
  ],
  "重新预览影响": [
    "Preview effects again",
    "影響を再確認"
  ],
  "合并不可撤销。媒体将归入目标标签，所有智能相册中的包含/排除条件会同步替换并去重，相关结果可能变化。确认前会核对影响数量和规则冲突；原文件不会删除。": [
    "Merging cannot be undone. Media move to the target tag; include/exclude rules in all smart albums are replaced and deduplicated, which may change results. Counts and conflicts are checked before confirmation. Original files are not deleted.",
    "統合は取り消せません。メディアは統合先タグにまとめ、すべてのスマートアルバムの条件を置換・重複排除するため、結果が変わる場合があります。確認前に対象数と条件の競合を確認します。元ファイルは削除しません。"
  ],
  "确认合并": [
    "Confirm merge",
    "統合を確認"
  ],
  "引用已保存，刷新失败：{0}": [
    "Reference saved; refresh failed: {0}",
    "参照は保存しましたが、更新に失敗しました：{0}"
  ],
  "保存失败，已恢复原层级：{0}": [
    "Save failed; original hierarchy restored: {0}",
    "保存に失敗し、元の階層に戻しました：{0}"
  ],
  "查看关联的照片与视频": [
    "View linked photos and videos",
    "関連する写真と動画を表示"
  ],
  "使用标签整理照片与视频。": [
    "Organize photos and videos with tags.",
    "タグで写真と動画を整理します。"
  ],
  "返回上一级": [
    "Up one level",
    "1階層上へ"
  ],
  "＋ 新建标签": [
    "＋ New tag",
    "＋ 新規タグ"
  ],
  "搜索标签...": [
    "Search tags…",
    "タグを検索…"
  ],
  "标签搜索顺序": [
    "Tag search order",
    "タグの検索順"
  ],
  "最近选择": [
    "Recently selected",
    "最近選択した順"
  ],
  "按名称（子标签跟随父标签）": [
    "Name (children follow parents)",
    "名前順（子タグは親タグの後）"
  ],
  "全部子标签 ·": [
    "All child tags ·",
    "すべての子タグ ·"
  ],
  "正在加载关联媒体…": [
    "Loading linked media…",
    "関連メディアを読み込み中…"
  ],
  "暂无关联媒体": [
    "No linked media",
    "関連メディアがありません"
  ],
  "可在图库中选择媒体并添加此标签。": [
    "Select media in the library and add this tag.",
    "ライブラリでメディアを選択し、このタグを追加してください。"
  ],
  "普通标签": [
    "Regular tags",
    "通常タグ"
  ],
  "没有匹配的标签": [
    "No matching tags",
    "一致するタグがありません"
  ],
  "拖动标签 {0}": [
    "Drag tag {0}",
    "タグ {0} をドラッグ"
  ],
  "拖动移动引用；Ctrl＋拖动复制引用": [
    "Drag to move reference; Ctrl+drag to copy",
    "ドラッグで参照を移動、Ctrl＋ドラッグでコピー"
  ],
  "{0}子标签 {1}": [
    "{0} child tags of {1}",
    "{1} の子タグを{0}"
  ],
  "展开": [
    "Expand",
    "展開"
  ],
  "折叠": [
    "Collapse",
    "折りたたむ"
  ],
  "▱ 目录": [
    "▱ Directory",
    "▱ ディレクトリ"
  ],
  " · 顶级及 {0} 个父标签": [
    " · Top level and {0} parents",
    " · 最上位および {0} 個の親タグ"
  ],
  " · 共享于 {0} 个父标签": [
    " · Shared by {0} parents",
    " · {0} 個の親タグで共有"
  ],
  "· 关联媒体已隐藏": [
    "· Linked media hidden",
    "· 関連メディアは非表示"
  ],
  "新增子标签 {0}": [
    "Add child tag to {0}",
    "{0} に子タグを追加"
  ],
  "新增子标签": [
    "Add child tag",
    "子タグを追加"
  ],
  "编辑标签 {0}": [
    "Edit tag {0}",
    "タグ {0} を編集"
  ],
  "编辑": [
    "Edit",
    "編集"
  ],
  "属性": [
    "Properties",
    "プロパティ"
  ],
  "合并": [
    "Merge",
    "統合"
  ],
  "删除标签 {0}": [
    "Delete tag {0}",
    "タグ {0} を削除"
  ],
  "还没有标签": [
    "No tags yet",
    "タグがまだありません"
  ],
  "点击“新建标签”，或在图库中为媒体添加标签。": [
    "Click “New tag” or add tags to media in the library.",
    "「新規タグ」をクリックするか、ライブラリでメディアにタグを追加してください。"
  ],
  "恢复显示": [
    "Show again",
    "再表示"
  ],
  "确认隐藏": [
    "Confirm hiding",
    "非表示を確認"
  ],
  "恢复标签关联媒体": [
    "Show media linked to tag",
    "タグに関連するメディアを再表示"
  ],
  "取消「{0}」的标签隐藏，共关联 {1} 项；单独隐藏或命中其他隐藏标签的媒体仍保持隐藏。": [
    "Unhide tag “{0}”, linked to {1} items. Media manually hidden or hidden by other tags remain hidden.",
    "タグ「{0}」による非表示を解除します。関連メディアは {1} 件です。手動や他のタグで非表示のメディアはそのままです。"
  ],
  "通过「{0}」隐藏目前 {1} 项可见媒体。之后关联该标签的媒体也会隐藏；标签与原文件保留，可随时恢复显示。": [
    "Hide {1} currently visible items through “{0}”. Future linked media will also be hidden. The tag and original files are kept; this can be reversed.",
    "「{0}」によって現在表示中の {1} 項目を非表示にします。今後関連するメディアにも適用します。タグと元のファイルは保持し、いつでも再表示できます。"
  ],
  "标签拖动提示": [
    "Tag drag hint",
    "タグのドラッグのヒント"
  ],
  "引用已保存": [
    "Reference saved",
    "参照を保存しました"
  ],
  "正在添加标签引用…": [
    "Adding tag reference…",
    "タグの参照を追加中…"
  ],
  "正在保存标签层级…": [
    "Saving tag hierarchy…",
    "タグの階層を保存中…"
  ],
  "复制引用：保留原位置，松手添加到目标位置": [
    "Copy reference: keep the original and release at the destination",
    "参照をコピー：元の位置を保持し、移動先で離してください"
  ],
  "移动引用：松手放置；按住 Ctrl 可复制引用": [
    "Move reference: release to drop; hold Ctrl to copy",
    "参照を移動：離して配置、Ctrlを押すとコピー"
  ],
  "拖动移动引用 · Ctrl＋拖动复制引用；拖到底栏可显示为顶级标签": [
    "Drag to move · Ctrl+drag to copy · Drop on this footer for top level",
    "ドラッグで移動 · Ctrl＋ドラッグでコピー · 最上位へはこのフッターにドロップ"
  ],
  "复制 {0} 项媒体到「{1}」；保留来源文件和目录层级，{2}。": [
    "Copy {0} media items to “{1}”; keep sources and folder hierarchy; {2}.",
    "{0} 項目を「{1}」にコピー。元ファイルと階層を保持し、{2}。"
  ],
  "按确认覆盖同名文件": [
    "overwrite same-name files as confirmed",
    "確認済みの同名ファイルを上書き"
  ],
  "同名内容不同则自动改名": [
    "automatically rename different content with the same name",
    "同名で内容が異なる場合は自動で名前を変更"
  ],
  "从「{0}」移动到「{1}」；校验成功后切换，保留原媒体和数据库。": [
    "Move from “{0}” to “{1}”; switch after verification, keeping original media and the database.",
    "「{0}」から「{1}」へ移動。検証成功後に切り替え、元のメディアとデータベースは保持します。"
  ],
  "旧记录未保存来源目录": [
    "Source directory not saved in old record",
    "旧記録に元ディレクトリなし"
  ],
  "范围：{0}；核对并清理 {1} 个缓存文件。保留原媒体与索引；已更新、正在生成或被占用的文件会跳过。": [
    "Scope: {0}; check and clear {1} cache files. Keep original media and index; skip updated, generating or busy files.",
    "対象：{0}。{1} 件のキャッシュを確認・消去します。元のメディアと登録情報は保持し、更新済み・生成中・使用中のファイルはスキップします。"
  ],
  "缓存目录": [
    "Cache directory",
    "キャッシュディレクトリ"
  ],
  "目录：{0}；递归应用 {1} 条目录标签规则{2}{3}{4}。": [
    "Directory: {0}; recursively apply {1} tag rules{2}{3}{4}.",
    "ディレクトリ：{0}。{1} 件のタグルールを再帰的に適用{2}{3}{4}。"
  ],
  "，并自动创建相册": [
    ", and automatically create albums",
    "し、アルバムを自動作成"
  ],
  "（保留目录层级）": [
    " (preserving directory hierarchy)",
    "（ディレクトリ階層を保持）"
  ],
  "新增": [
    "Add",
    "追加"
  ],
  "标签编辑 · {0}": [
    "Tag edit · {0}",
    "タグ編集 · {0}"
  ],
  "{0}标签：{1}；对 {2} 项媒体{3}标签{4}。": [
    "{0}Tag: {1}; {3} this tag on {2} media items{4}.",
    "{0}タグ：{1}。{2} 項目にタグを{3}{4}。"
  ],
  "目录：{0}（含子目录）；": [
    "Directory: {0} (including subdirectories); ",
    "ディレクトリ：{0}（子ディレクトリを含む）；"
  ],
  "旧记录未保存标签名称": [
    "Tag name not saved in old record",
    "旧記録にタグ名なし"
  ],
  "，子标签会自动包含祖先标签": [
    "; child tags automatically include ancestors",
    "、子タグには祖先タグを自動で含む"
  ],
  "完全重复检测": [
    "Exact duplicate detection",
    "完全重複の検出"
  ],
  "{0}同大小候选 {1} 项，逐项计算 SHA-256 核验内容。大小不同的文件不进入内容核验。": [
    "{0}{1} same-size candidates; compute SHA-256 per file to verify content. Files of different sizes are not compared.",
    "{0}同サイズの候補 {1} 件をSHA-256で検証します。サイズが異なるファイルは内容検証の対象外です。"
  ],
  "预筛范围 {0} 项；": [
    "Initial scope: {0} items; ",
    "事前選別の対象 {0} 件；"
  ],
  "旧记录未保存预筛前数量；": [
    "Initial count not saved in old record; ",
    "旧記録に選別前の件数なし；"
  ],
  "为 {0} 张照片提取视觉特征并比较相似度；视频不参与。": [
    "Extract visual features from {0} photos and compare similarity. Videos are excluded.",
    "{0} 枚の写真から視覚的特徴を抽出し、類似度を比較します。動画は対象外です。"
  ],
  "永久删除媒体": [
    "Permanently delete media",
    "メディアを完全に削除"
  ],
  "移入软件回收站": [
    "Move to app recycle bin",
    "ソフトのごみ箱へ移動"
  ],
  "处理 {0} 项媒体{1}。": [
    "Process {0} media items{1}.",
    "{0} 項目のメディアを処理{1}。"
  ],
  "，按确认计划删除勾选文件{0}": [
    "; delete selected files according to the confirmed plan{0}",
    "、確認済みの計画に従って選択ファイルを削除{0}"
  ],
  "，包含已确认的整组删除": [
    ", including confirmed whole-group deletions",
    "（確認済みのグループ全体の削除を含む）"
  ],
  "还原媒体": [
    "Restore media",
    "メディアを復元"
  ],
  "还原 {0} 项到{1}，不覆盖同名文件。": [
    "Restore {0} items to {1}, without overwriting same-name files.",
    "{0} 項目を{1}に復元します。同名ファイルは上書きしません。"
  ],
  "原始位置": [
    "the original location",
    "元の場所"
  ],
  "永久删除 {0} 项回收站文件。": [
    "Permanently delete {0} files from the recycle bin.",
    "ごみ箱の {0} ファイルを完全に削除します。"
  ],
  "同步 Windows 隐藏属性{0}": [
    "Sync Windows hidden attributes{0}",
    "Windowsの隠し属性を同期{0}"
  ],
  "· 取消隐藏": [
    "· Unhide",
    "· 非表示を解除"
  ],
  "· 隐藏": [
    "· Hide",
    "· 非表示"
  ],
  "按当前手动隐藏、标签规则及单张显示例外，更新 {0} 项媒体的 Windows 隐藏属性；保留其他属性，取消隐藏恢复软件修改前的状态。": [
    "Update Windows hidden attributes for {0} items according to manual hiding, tag rules and per-item exceptions. Keep other attributes; unhiding restores their previous state.",
    "手動の非表示、タグ条件、個別例外に従って {0} 項目のWindows隠し属性を更新します。他の属性は保持し、解除時はソフトで変更する前の状態に戻します。"
  ],
  "取消隐藏媒体": [
    "Unhide media",
    "メディアの非表示を解除"
  ],
  "隐藏媒体": [
    "Hide media",
    "メディアを非表示"
  ],
  "更新 {0} 项媒体的隐藏状态。": [
    "Update hidden status for {0} media items.",
    "{0} 項目のメディアの非表示状態を更新します。"
  ],
  "导出媒体副本": [
    "Export media copies",
    "メディアのコピーを出力"
  ],
  "导出 {0} 项到「{1}」；{2}{3}{4}。": [
    "Export {0} items to “{1}”; {2}{3}{4}.",
    "{0} 項目を「{1}」に出力。{2}{3}{4}。"
  ],
  "旧记录未保存目录": [
    "Directory not saved in old record",
    "旧記録にディレクトリなし"
  ],
  "按拍摄时间命名": [
    "Name by capture time",
    "撮影日時で命名"
  ],
  "自定义前缀 {0}": [
    "Custom prefix {0}",
    "指定の接頭辞 {0}"
  ],
  "原始命名": [
    "Original naming",
    "元の名前"
  ],
  "；移除GPS": [
    "; remove GPS",
    "；GPSを除去"
  ],
  "；导出XMP": [
    "; export XMP",
    "；XMPを出力"
  ],
  "为 {0} 张照片补全足迹地点；不创建标签或相册，优先复用已保存的 GPS，仅缺少元数据的旧项目补读原文件。": [
    "Update places for {0} photos without creating tags or albums. Reuse saved GPS; read originals only for older items missing metadata.",
    "{0} 枚の写真の場所を更新します。タグやアルバムは作成しません。保存済みGPSを再利用し、メタデータがない旧項目だけ元のファイルを読み込みます。"
  ],
  "缩略图生成": [
    "Thumbnail generation",
    "サムネイル生成"
  ],
  "本批共 {0} 项媒体，文件与失败原因在详情中逐项保存。": [
    "This batch has {0} media items. Files and failures are saved individually in task details.",
    "このバッチは {0} 項目です。ファイル情報と失敗理由は詳細に個別保存します。"
  ],
  "生成兼容视频预览": [
    "Generate compatible video preview",
    "互換動画プレビューを生成"
  ],
  "{0}；已完成 {1}/{2} 秒。关闭媒体后暂停，重新打开继续；当前未完成片段会重新生成。": [
    "{0}; {1}/{2} seconds complete. Closing pauses; reopening resumes. The unfinished segment is regenerated.",
    "{0}；{1}/{2} 秒完了。閉じると一時停止し、再度開くと再開します。未完了の区間は再生成します。"
  ],
  "兼容视频准备": [
    "Preparing compatible video",
    "互換動画を準備中"
  ],
  "目录增量更新": [
    "Incremental directory update",
    "ディレクトリの差分更新"
  ],
  "目录：{0}；{1} 项待扫描。扫描明细目前仅记录失败文件。": [
    "Directory: {0}; {1} items to scan. Only failed files are currently recorded in scan details.",
    "ディレクトリ：{0}。スキャン予定 {1} 項目。現在は失敗したファイルのみを詳細に記録します。"
  ],
  "处理 {0} 项媒体。": [
    "Process {0} media items.",
    "{0} 項目のメディアを処理します。"
  ],
  "旧记录未保存": [
    "Not saved in old record",
    "旧記録に情報なし"
  ],
  "月份选择失败，请重试": [
    "Month selection failed. Try again.",
    "月の選択に失敗しました。再試行してください"
  ],
  "{0}\n{1}\n文件大小：{2}": [
    "{0}\n{1}\nFile size: {2}",
    "{0}\n{1}\nファイルサイズ：{2}"
  ],
  "标签：": [
    "Tags:",
    "タグ："
  ],
  "暂无标签": [
    "No tags",
    "タグなし"
  ],
  "选择{0}全部媒体": [
    "Select all media in {0}",
    "{0} の全メディアを選択"
  ],
  "媒体标签": [
    "Media tags",
    "メディアのタグ"
  ],
  "读取播放列表失败：{0}": [
    "Failed to read playlist: {0}",
    "再生リストを読み込めませんでした：{0}"
  ],
  "读取胶片预览失败：{0}": [
    "Failed to read filmstrip: {0}",
    "フィルムストリップを読み込めませんでした：{0}"
  ],
  "后续媒体已移除或不可用，请刷新图库后重试": [
    "Following media were removed or are unavailable. Refresh the library and try again.",
    "後続のメディアは削除済みか利用できません。ライブラリを更新して再試行してください"
  ],
  "切换媒体失败：{0}": [
    "Failed to switch media: {0}",
    "メディアの切り替えに失敗しました：{0}"
  ],
  "该位置已包含此引用": [
    "This reference already exists here",
    "この場所には参照が既に存在します"
  ],
  "不能放到该位置": [
    "Cannot drop here",
    "ここには配置できません"
  ],
  "＋ 复制引用": [
    "＋ Copy reference",
    "＋ 参照をコピー"
  ],
  "移动引用": [
    "Move reference",
    "参照を移動"
  ],
  "媒体浏览菜单": [
    "Media viewer menu",
    "メディア閲覧メニュー"
  ],
  "胶片条": [
    "Filmstrip",
    "フィルムストリップ"
  ],
  "第 {0} 项": [
    "Item {0}",
    "第 {0} 項目"
  ],
  "正在加载缩略图": [
    "Loading thumbnail",
    "サムネイルを読み込み中"
  ],
  "胶片加载失败 · 重试": [
    "Filmstrip failed · Retry",
    "フィルムストリップ読み込み失敗 · 再試行"
  ],
  "{0}\n文件大小：{1}": [
    "{0}\nFile size: {1}",
    "{0}\nファイルサイズ：{1}"
  ],
  "后台任务队列已满，最多排队 {0} 个任务": [
    "The background task queue is full; up to {0} tasks can be queued.",
    "バックグラウンドタスクキューが満杯です。最大{0}件までキューに追加できます。"
  ],
  "任务队列 {0}/{1}": [
    "Task queue {0}/{1}",
    "タスクキュー {0}/{1}"
  ],
  "删除相册内所有媒体": [
    "Delete all media in the album",
    "アルバム内のすべてのメディアを削除"
  ],
  "媒体将移入软件回收站，可稍后还原；共享媒体也会一并处理。": [
    "Media will be moved to Lumina's recycle bin and can be restored later; shared media will be included too.",
    "メディアはLuminaのごみ箱に移動され後で復元できます。共有メディアも対象です。"
  ],
};

