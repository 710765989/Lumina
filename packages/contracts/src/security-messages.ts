export const m3SecurityMessages:Record<string,[string,string]>={
 "该媒体尚未加入任何相册":["This media is not in any album","このメディアはアルバムに追加されていません"],
 "在相册中查看":["View in album","アルバムで表示"],
 "新相册名称":["New album name","新しいアルバム名"],
 "+新建相册":["+ New album","+ 新しいアルバム"],
 "选择相册":["Choose album","アルバムを選択"],
 "仅作为下级相册入口":["Navigation to child albums only","子アルバムへの入口のみ"],
 "继承上级权限":["Inherits parent permissions","上位の権限を継承"],
 "允许访问全部相册":["Allow access to all albums","すべてのアルバムへのアクセスを許可"],
 "勾选父级同步下级；单独授权子相册时，上级仅作为入口。横线表示下级权限不同。复制和导出还需要对应功能权限。":["Selecting a parent updates its children. Granting a child alone keeps parents as navigation only. A dash means mixed child permissions. Copying and exporting also require the corresponding feature permissions.","親を選ぶと子にも適用されます。子だけを許可した場合、親は入口としてのみ表示されます。横線は子の権限が異なることを示します。コピーやエクスポートには機能の権限も必要です。"],
 "仅显示已授权相册及其中的媒体。上级只作为导航入口，不会开放其他子相册或散落文件；同一媒体出现在未授权相册中，不影响已获授权的访问。":["Only granted albums and their media are shown. Parents provide navigation without granting other children or loose files. Membership in an ungranted album does not remove an existing grant.","許可されたアルバムとそのメディアだけを表示します。親は入口のみで、他の子や未分類ファイルは公開しません。同じメディアが未許可のアルバムにあっても、許可済みのアクセスは維持されます。"],
 "允许浏览全部相册及未加入相册的媒体；下方取消勾选可限制指定分支，同一媒体出现在被限制相册时仍会受限。":["All albums and unfiled media are accessible. Clear a branch below to restrict it; shared media in a restricted album remain restricted.","すべてのアルバムと未分類メディアを閲覧できます。下でチェックを外すとその階層を制限し、制限アルバム内の共有メディアも対象になります。"],
 "正在退出登录…":["Signing out…","ログアウトしています…"],
 "注销账号":["Delete account","アカウントを削除"],
 "包含下级相册":["Includes child albums","子アルバムを含む"],
 "展开 {0}":["Expand {0}","{0}を展開"],
 "收拢 {0}":["Collapse {0}","{0}を折りたたむ"],
 "文件夹与相册共用一棵权限树。勾选父级会同步全部下级；单独勾选子相册会开放上级路径，其他分支保持原设置。横线表示下级权限不一致。":["Folders and albums share one permission tree. Selecting a parent updates all descendants. Selecting a child opens its ancestor path and keeps other branches unchanged. A dash indicates mixed child permissions.","フォルダーとアルバムの権限は同じツリーで管理します。親を選ぶとすべての子に適用され、子だけを選ぶと上位への経路が許可されます。他の分岐は変更されません。横線は子の権限が混在している状態です。"],
 "同一媒体属于多个相册时，任一相册禁止查看或交付都会限制该媒体；允许查看不代表允许复制或导出，还需开启对应功能权限。":["If media belongs to multiple albums, a viewing or delivery restriction in any album applies to it. Viewing access does not grant copy or export: enable the corresponding feature permissions too.","同じメディアが複数のアルバムに属する場合、いずれかの閲覧・書き出し制限が適用されます。閲覧を許可してもコピー・エクスポートには対応する機能権限が別途必要です。"],
 "对全部相册的查看和交付权限生效，保存账号与权限后应用。":["Sets viewing and delivery permissions for all albums. Save account and permissions to apply.", "すべてのアルバムの閲覧・書き出し権限を設定します。アカウントと権限を保存すると適用されます。"],
 "选择方案后点击“保存账号与权限”才对所选账号生效；编辑或删除方案不会自动改变已有账号权限。":["Choose a profile, then click Save account and permissions to apply it to the selected account. Editing or deleting a profile does not change existing account permissions.", "プロファイル選択後「アカウントと権限を保存」で選択中のアカウントに適用されます。プロファイルの編集・削除だけでは既存の権限は変わりません。"],
 "密码长度为8～128个字符。":["Use 8–128 characters for the password.", "パスワードは8～128文字で入力してください。"],
 "密码至少需要8个字符，当前已输入{0}个。":["Password needs at least 8 characters; {0} entered.", "パスワードは8文字以上必要です。現在{0}文字です。"],
 "密码至少需要8个字符":["Password must contain at least 8 characters", "パスワードは8文字以上で入力してください"],
 "请勾选确认授予管理员权限":["Check the box to confirm administrator access", "管理者権限の付与を確認するチェックを入れてください"],
 "请再次输入密码":["Enter the password again", "パスワードをもう一度入力してください"],
 "请输入显示名":["Enter a display name", "表示名を入力してください"],
 "请输入账号名":["Enter an account name", "アカウント名を入力してください"],
 "请输入当前密码":["Enter your current password", "現在のパスワードを入力してください"],
 "账号与权限已保存":["Account and permissions saved", "アカウントと権限を保存しました"],
 "保存账号与权限":["Save account and permissions", "アカウントと権限を保存"],
 "账号资料与权限更改将在点击“保存账号与权限”后一起生效。":["Account details and permission changes apply together when you click Save account and permissions.", "アカウント情報と権限の変更は「アカウントと権限を保存」を押すとまとめて適用されます。"],
 "关闭后，此账号不能登录，已登录会话也会失效；账号及图库数据保留。保存账号与权限后生效。":["Turning this off prevents sign-in and ends existing sessions. Account and library data are kept. Applies after saving the account and permissions.", "オフにするとログインできなくなり、既存のセッションも無効になります。アカウントとライブラリのデータは残ります。保存後に適用されます。"],
 "不能停用当前登录账号；如需免登录使用，请选择上方的“关闭账号登录”。":["You cannot disable your signed-in account. To use the app without signing in, choose Turn off account sign-in above.", "現在ログイン中のアカウントは無効にできません。ログイン不要で使用するには、上の「アカウントログインを無効にする」を選択してください。"],
 "允许此账号登录":["Allow this account to sign in", "このアカウントのログインを許可"],
 "权限设置":["Permissions", "権限設定"],
 "账号资料":["Account details", "アカウント情報"],
 "正在修改左侧选中的已有账号；如需添加账号，请点击右上角“新建账号”。":["You are editing the existing account selected on the left. To add one, click New account at the top right.", "左側で選択した既存のアカウントを編集中です。追加するには右上の「新規アカウント」をクリックしてください。"],
 "当前登录账号":["Signed-in account", "現在ログイン中のアカウント"],
 "编辑账号 · {0}":["Edit account · {0}", "アカウントを編集 · {0}"],
 "已隐藏，在哪里找回？":["Hidden. Where can I find it?", "非表示にした内容を探すには？"],
 "可在「账号管理 → 隐藏图库」查看和恢复隐藏内容。标签和目录也可通过旁边的「管理隐藏标签」「管理隐藏目录」恢复，按账号权限显示入口。":["View and restore hidden content in Account management → Hidden library. Use Manage hidden tags or Manage hidden directories next to it for tags and directories. Available tools depend on account permissions.", "「アカウント管理 → 非表示ライブラリ」で内容の確認と復元ができます。タグやフォルダーは隣の管理機能から復元できます。権限のある機能のみ表示されます。"],
 "隐藏不会删除或加密原文件。此提示仅在当前账号首次隐藏时显示。":["Hiding does not delete or encrypt originals. This tip appears only the first time this account hides something.", "非表示にしても原本は削除・暗号化されません。この案内は現在のアカウントで初めて非表示にした時のみ表示されます。"],
 "前往管理":["Open management", "管理を開く"],
 "知道了":["Got it", "了解"],
 "封面与地点内排序一致：按{0}{1}，取前4张可用照片":["Cover follows the place order: {0}, {1}; first 4 available photos.", "カバーは場所内と同じ並び順（{0}・{1}）で、先頭の利用可能な写真4枚を使用します。"],
 "浏览与搜索始终允许；隐藏管理需单独授权，目录设置、系统设置和审计仅管理员可用。":["Browsing and search are always allowed. Hidden content management requires a separate grant; directory settings, system settings and audit are administrator-only.", "閲覧と検索は常に利用できます。非表示の管理には個別の権限が必要です。フォルダー設定、システム設定、監査は管理者専用です。"],
 "隐藏管理权限":["Hidden content permissions", "非表示の管理権限"],
 "默认关闭；仅管理员或明确获授权的账号可查看及设置对应隐藏内容。":["Off by default. Only administrators or explicitly authorized accounts can view and manage the corresponding hidden content.", "既定では無効です。管理者または明示的に許可されたアカウントのみ、対応する非表示内容の閲覧と設定ができます。"],
 "集中管理隐藏媒体、标签和目录；隐藏不会加密原文件。":["Manage hidden media, tags and directories in one place. Hiding does not encrypt originals.", "非表示のメディア、タグ、フォルダーをまとめて管理します。非表示にしても原本は暗号化されません。"],
 "管理隐藏图库":["Manage hidden library", "非表示ライブラリを管理"],
 "管理隐藏目录":["Manage hidden directories", "非表示フォルダーを管理"],
 "隐藏目录及其子目录中的媒体，新增文件也会继承；目录继续索引，停用状态不变。取消隐藏目录后，其他隐藏规则仍保留。":["Hide media in a directory and all subdirectories, including newly added files. Indexing continues and enabled status stays unchanged. Other hiding rules remain after unhiding.", "フォルダーとすべてのサブフォルダー内のメディアを非表示にします。新しいファイルにも適用されます。索引作成と有効状態は変わりません。解除後も他の非表示ルールは維持されます。"],
 "搜索图库目录":["Search library directories", "ライブラリフォルダーを検索"],
 "取消隐藏目录":["Unhide directory", "フォルダーの非表示を解除"],
 "隐藏目录":["Hide directory", "フォルダーを非表示"],
 "没有匹配的目录":["No matching directories", "一致するフォルダーがありません"],
 "同时隐藏标签及子标签":["Also hide this tag and its descendants", "タグと子タグも非表示"],
 "勾选时同时隐藏关联媒体和标签及子标签；可在隐藏图库附近的管理入口恢复。":["Checking this also checks media hiding and hides this tag and its descendants. Restore them from the management tools next to Hidden Library.", "チェックすると関連メディアの非表示も有効になり、タグと子タグを非表示にします。非表示ライブラリ付近の管理機能から解除できます。"],
 "恢复时同时解除该标签的关联媒体隐藏和标签隐藏，子标签单独设置的隐藏保留；共享子标签在其他引用下也遵循隐藏规则。":["Restoring clears both tag hiding and media hiding for this tag. Separately hidden descendants remain hidden; shared descendants follow the rule in all references.", "解除するとタグと関連メディアの非表示を解除します。子タグに個別設定した非表示は維持され、共有子タグには他の参照先でも非表示が適用されます。"],
 "显示全部标签以设置隐藏":["Show all tags to manage hiding", "すべてのタグを表示して非表示を設定"],
 "该媒体因目录隐藏，请在管理隐藏目录中取消隐藏":["This media is hidden by its directory. Unhide it in Manage hidden directories.", "このメディアはフォルダーの設定で非表示です。「非表示フォルダーを管理」から解除してください。"],
 "隐藏内容仅管理员或获授权账号可访问":["Only administrators or authorized accounts can access hidden content", "非表示の内容には管理者または許可されたアカウントのみアクセスできます"],
 "目录不存在":["Directory not found", "フォルダーが存在しません"],
 "删除我的账号":["Delete my account","自分のアカウントを削除"],
 "主管理员不能删除自己，请使用“关闭账号登录”。":["The primary administrator cannot delete their own account. Use “Turn off account sign-in” instead.","主管理者は自分のアカウントを削除できません。「アカウントログインを無効にする」を使用してください。"],
 "主管理员不能删除当前登录账号，请使用关闭账号登录":["The primary administrator cannot delete their own account. Turn off account sign-in instead.","主管理者は自分のアカウントを削除できません。アカウントログインを無効にしてください。"],
 "只能删除自己的账号":["You can only delete your own account","削除できるのは自分のアカウントのみです"],
"准备加密预览":["Prepare encrypted preview","暗号化プレビューを準備"],
 "全部展开":["Expand all","すべて展開"],
 "全部收拢":["Collapse all","すべて折りたたむ"],
 "折叠仅影响显示，加密仍包含全部下级相册。":["Collapsing only changes the display. Encryption still includes all descendant albums.","折りたたみは表示のみを変更します。暗号化にはすべての下位アルバムが含まれます。"],
 "收拢相册 {0}":["Collapse album {0}","アルバム {0} を折りたたむ"],
 "展开相册 {0}":["Expand album {0}","アルバム {0} を展開"],

 "全部移出并还原":["Restore everything from vault", "保管庫のすべてを元に戻す"],
 "确认全部还原":["Confirm restore all", "すべて元に戻すことを確認"],
 "将 {0} 项媒体（{1}）和 {2} 个相册还原到原位置；原有隐藏状态保留，同名文件不会覆盖。旧的移入任务将停止且不能恢复。":["Restore {0} items ({1}) and {2} albums to their original locations. Existing hidden rules remain; files are never overwritten. Older import tasks will stop and cannot resume.", "{0}件のメディア（{1}）と{2}個のアルバムを元の場所に戻します。元の非表示設定は維持され、同名ファイルは上書きしません。以前の移入タスクは停止し、再開できなくなります。"],
 "删除空相册":["Delete empty album", "空のアルバムを削除"],
 "删除“{0}”及其空的下级相册，共 {1} 个记录。不会删除媒体文件，已单独移出的子相册保留。":["Delete “{0}” and its empty descendants ({1} records). No media files are deleted; separately restored child albums are kept.", "「{0}」と空の下位アルバム、計{1}件の記録を削除します。メディアファイルと個別に復元した子アルバムは残ります。"],
 "搜索加密相册":["Search encrypted albums", "暗号化アルバムを検索"],
 "搜索相册名称或层级…":["Search album names or paths…", "アルバム名や階層を検索…"],
 "解锁并恢复保险库任务":["Unlock and resume vault task", "ロックを解除して保管庫タスクを再開"],
 "保险库已锁定，验证当前管理员密码后继续此任务。":["Verify the current administrator password to unlock the vault and continue this task.", "現在の管理者パスワードを確認し、保管庫のロックを解除してタスクを再開します。"],
 "正在验证…":["Verifying…", "確認中…"],
 "解锁并继续":["Unlock and continue", "ロックを解除して続行"],
 "已由后续保险库操作替代，不能恢复此任务。":["A later vault operation superseded this task. It cannot resume.", "後の保管庫操作に置き換えられたため、このタスクは再開できません。"],
 "处理 {0} 项媒体，已完成的文件操作保留。":["Process {0} media items. Completed file operations are retained.", "{0}件のメディアを処理します。完了したファイル操作は保持されます。"],
 "相册仍有加密媒体，请先移出并还原。":["The album still has encrypted media. Restore them first.", "暗号化メディアが残っています。先に元に戻してください。"],
 "保险库内容已变化，请重新确认":["Vault contents changed. Review and confirm again.", "保管庫の内容が変更されました。もう一度確認してください。"],
 "任务已取消，已完成的文件操作保留":["Task cancelled. Completed file operations are retained.", "タスクをキャンセルしました。完了したファイル操作は保持されます。"],
 "原件与加密副本内容不同，已保留两份文件，请核对后重试":["The original differs from the encrypted copy. Both were kept; check them before retrying.", "原本と暗号化コピーの内容が異なります。両方を保持したので、確認してから再試行してください。"],
 "原件仍在原位置，请先取消移入后从图库移动":["The original is still in place. Cancel its import before moving it from the library.", "原本は元の場所にあります。移入を取り消してからライブラリで移動してください。"],
 "原件不可用且加密副本尚未完整，已保留现有数据，请先找回原件":["The original is unavailable and its encrypted copy is incomplete. Existing data was kept; recover the original first.", "原本が利用できず、暗号化コピーも不完全です。既存データは保持しています。先に原本を復旧してください。"],

 "连续点击版本号5次打开本机救援": [
  "Click the version five times to open local recovery",
  "バージョンを5回クリックしてローカル復旧を開きます"
 ],
 "账号救援恢复码": [
  "Account recovery code",
  "アカウント復旧コード"
 ],
 "用于忘记管理员密码后的本机救援，与保险库恢复码分别保管。": [
  "Recover a local account if you forget the administrator password. Keep this separate from the vault recovery code.",
  "管理者パスワードを忘れた場合のローカル復旧に使います。保管庫の復旧コードとは別に保管してください。"
 ],
 "救援恢复码已设置": [
  "Account recovery code is configured",
  "アカウント復旧コードは設定済みです"
 ],
 "尚未设置救援恢复码": [
  "Account recovery code is not configured",
  "アカウント復旧コードは未設定です"
 ],
 "当前救援恢复码": [
  "Current account recovery code",
  "現在のアカウント復旧コード"
 ],
 "轮换救援恢复码": [
  "Replace account recovery code",
  "アカウント復旧コードを更新"
 ],
 "生成救援恢复码": [
  "Generate account recovery code",
  "アカウント復旧コードを生成"
 ],
 "保存账号救援恢复码": [
  "Save account recovery code",
  "アカウント復旧コードを保管"
 ],
 "救援恢复码已保存": [
  "Account recovery code saved",
  "アカウント復旧コードを保存しました"
 ],
 "恢复码只显示这一次。请抄写或保存到安全位置，不要与加密文件放在一起。": [
  "This code is shown only once. Write it down or save it somewhere safe, separately from the encrypted files.",
  "このコードは一度だけ表示されます。書き留めるか安全な場所に保存し、暗号化ファイルとは別に保管してください。"
 ],
 "新恢复码": [
  "New recovery code",
  "新しい復旧コード"
 ],
 "复制恢复码": [
  "Copy recovery code",
  "復旧コードをコピー"
 ],
 "重新输入恢复码以确认已保存": [
  "Enter the recovery code again to confirm you saved it",
  "保存確認のため復旧コードを再入力"
 ],
 "确认已保存": [
  "Confirm saved",
  "保存したことを確認"
 ],
 "本机账号救援": [
  "Local account recovery",
  "ローカルアカウント復旧"
 ],
 "每次操作均验证独立救援码并记录审计。账号救援不会直接解密保险库。": [
  "Each operation verifies the recovery code and is audited. Account recovery does not decrypt the vault.",
  "操作ごとに復旧コードを確認し、監査記録に残します。アカウントの復旧だけでは保管庫は復号されません。"
 ],
 "救援恢复码": [
  "Account recovery code",
  "アカウント復旧コード"
 ],
 "验证并查看账号": [
  "Verify and list accounts",
  "確認してアカウントを表示"
 ],
 "选择要恢复的账号": [
  "Select an account to recover",
  "復旧するアカウントを選択"
 ],
 "确认对所选账号执行救援操作": [
  "Confirm recovery for the selected account",
  "選択したアカウントの復旧操作を確認"
 ],
 "重置所选账号密码": [
  "Reset selected account password",
  "選択したアカウントのパスワードをリセット"
 ],
 "保存救援账号状态": [
  "Save recovered account settings",
  "復旧アカウントの設定を保存"
 ],
 "检查数据库": [
  "Check database",
  "データベースを検査"
 ],
 "重建搜索索引": [
  "Rebuild search index",
  "検索インデックスを再構築"
 ],
 "导出整理元数据": [
  "Export organization metadata",
  "整理メタデータをエクスポート"
 ],
 "救援操作已完成": [
  "Recovery operation completed",
  "復旧操作が完了しました"
 ],
 "已保存到：{0}": [
  "Saved to: {0}",
  "保存先：{0}"
 ],
 "导出审计记录": [
  "Export audit records",
  "監査記録をエクスポート"
 ],
 "已导出 {0} 条审计记录到：{1}": [
  "Exported {0} audit records to: {1}",
  "{0}件の監査記録をエクスポートしました：{1}"
 ],
 "加密保险库": [
  "Encrypted vault",
  "暗号化保管庫"
 ],
 "将媒体移入加密存储，原件和缩略图一同保护；移出后恢复正常使用。": [
  "Move media into encrypted storage to protect originals and thumbnails. Restore them to use them normally.",
  "原本とサムネイルを暗号化して保護します。取り出すと通常どおり使用できます。"
 ],
 "打开保险库": [
  "Open vault",
  "保管庫を開く"
 ],
 "锁定保险库": [
  "Lock vault",
  "保管庫をロック"
 ],
 "5分钟无操作自动回锁。切换账号或退出登录也会回锁，恢复账号密码不能绕过保险库加密。": [
  "Locks after five minutes of inactivity, when switching accounts, or on sign-out. Resetting an account password cannot bypass vault encryption.",
  "5分間操作がない場合、アカウント切り替え時、ログアウト時にロックします。パスワードのリセットで暗号化を回避することはできません。"
 ],
 "当前管理员密码": [
  "Current administrator password",
  "現在の管理者パスワード"
 ],
 "独立保险库恢复码": [
  "Separate vault recovery code",
  "保管庫専用の復旧コード"
 ],
 "创建加密保险库": [
  "Create encrypted vault",
  "暗号化保管庫を作成"
 ],
 "使用恢复码解锁并关联当前账号": [
  "Unlock with recovery code and link this account",
  "復旧コードでロック解除し、このアカウントに関連付ける"
 ],
 "验证并解锁": [
  "Verify and unlock",
  "確認してロック解除"
 ],
 "返回密码解锁": [
  "Use password instead",
  "パスワードで解除する"
 ],
 "使用独立保险库恢复码": [
  "Use vault recovery code",
  "保管庫専用の復旧コードを使用"
 ],
 "选择媒体移入": [
  "Choose media to move in",
  "保管するメディアを選択"
 ],
 "移出并还原原位置": [
  "Restore to original location",
  "元の場所に戻す"
 ],
 "移出到其他目录": [
  "Restore to another folder",
  "別のフォルダーに取り出す"
 ],
 "轮换保险库恢复码": [
  "Replace vault recovery code",
  "保管庫の復旧コードを更新"
 ],
 "确认执行文件移入或移出，已完成的部分不会因取消而回退": [
  "Confirm moving files in or out. Cancelling does not undo completed files.",
  "ファイルの移動を確認します。キャンセルしても完了した操作は元に戻りません。"
 ],
 "搜索要移入的媒体…": [
  "Search media to move in…",
  "保管するメディアを検索…"
 ],
 "每次显示前100条匹配结果，可输入文件名缩小范围。": [
  "Shows the first 100 matches. Enter a filename to narrow the results.",
  "一致する先頭100件を表示します。ファイル名を入力して絞り込めます。"
 ],
 "移入已选择的 {0} 项": [
  "Move {0} selected items into vault",
  "選択した{0}件を保管庫に移動"
 ],
 "当前保险库恢复码": [
  "Current vault recovery code",
  "現在の保管庫復旧コード"
 ],
 "生成新的保险库恢复码": [
  "Generate new vault recovery code",
  "新しい保管庫復旧コードを生成"
 ],
 "已加密": [
  "Encrypted",
  "暗号化済み"
 ],
 "整理未完成，可在任务状态继续": [
  "Move unfinished; resume from task status",
  "移動は未完了です。タスク状態から再開できます"
 ],
 "保险库任务正在后台处理，可在任务状态暂停或取消。": [
  "Vault task is running in the background. Pause or cancel it from task status.",
  "保管庫タスクをバックグラウンドで処理中です。タスク状態から一時停止またはキャンセルできます。"
 ],
 "保存独立保险库恢复码": [
  "Save separate vault recovery code",
  "保管庫専用の復旧コードを保管"
 ],
 "此格式暂不能在保险库中预览，请移出后使用其他播放器。": [
  "This format cannot be previewed in the vault. Restore it and use another viewer or player.",
  "この形式は保管庫内でプレビューできません。取り出して別のビューアーやプレーヤーを使用してください。"
 ],
 "请妥善保存管理员密码；启用后请生成并保存独立救援恢复码。": [
  "Keep your administrator password safe. After enabling sign-in, generate and save a separate account recovery code.",
  "管理者パスワードを安全に保管し、ログインを有効にした後に専用のアカウント復旧コードを生成して保管してください。"
 ],
 "移入保险库": [
  "Move into vault",
  "保管庫に移動"
 ],
 "移出保险库": [
  "Restore from vault",
  "保管庫から取り出す"
 ],
 "安全验证超时，请重试": [
  "Security verification timed out. Try again.",
  "セキュリティ確認がタイムアウトしました。再試行してください。"
 ],
 "安全验证组件不可用，请检查安装文件": [
  "Security verification component is unavailable. Check the installation files.",
  "セキュリティ確認コンポーネントを使用できません。インストールファイルを確認してください。"
 ],
 "安全凭据格式无效": [
  "Security credential format is invalid",
  "セキュリティ認証情報の形式が無効です"
 ],
 "救援码尝试过多，请在5分钟后重试": [
  "Too many recovery attempts. Try again in five minutes.",
  "復旧コードの試行回数が多すぎます。5分後に再試行してください。"
 ],
 "救援恢复码不正确": [
  "The account recovery code is incorrect",
  "アカウント復旧コードが正しくありません"
 ],
 "尚未设置救援恢复码，请先由管理员设置": [
  "Ask an administrator to configure an account recovery code first",
  "管理者が先にアカウント復旧コードを設定してください"
 ],
 "轮换救援码需要当前救援码": [
  "The current recovery code is required to replace it",
  "更新には現在の復旧コードが必要です"
 ],
 "保存确认已过期，请重新生成救援码": [
  "Confirmation expired. Generate a new recovery code.",
  "保存確認の期限が切れました。復旧コードを再生成してください。"
 ],
 "请正确输入刚才显示的救援码": [
  "Enter the recovery code that was just displayed",
  "直前に表示された復旧コードを正しく入力してください"
 ],
 "请先暂停或完成当前任务，再执行救援操作": [
  "Pause or finish current tasks before running recovery",
  "現在のタスクを一時停止または完了してから復旧してください"
 ],
 "保险库已锁定，请重新验证": [
  "The vault is locked. Authenticate again.",
  "保管庫はロックされています。再度認証してください。"
 ],
 "无法解锁保险库，请核对密码或使用独立保险库恢复码": [
  "Cannot unlock the vault. Check the password or use its separate recovery code.",
  "保管庫を解除できません。パスワードを確認するか、専用の復旧コードを使用してください。"
 ],
 "加密内容校验失败，文件可能已损坏或被修改": [
  "Encrypted content verification failed. The file may be damaged or modified.",
  "暗号化内容の検証に失敗しました。ファイルが破損または変更されている可能性があります。"
 ],
 "此管理员尚未关联保险库，请使用独立保险库恢复码": [
  "This administrator is not linked to the vault. Use the vault recovery code.",
  "この管理者は保管庫に関連付けられていません。保管庫の復旧コードを使用してください。"
 ],
 "请先启用并登录管理员账号": [
  "Enable account sign-in and sign in as an administrator first",
  "アカウントログインを有効にし、管理者でログインしてください"
 ],
 "还原位置已存在同名文件，请选择其他目录": [
  "A file with this name already exists at the restore location. Choose another folder.",
  "復元先に同名ファイルが存在します。別のフォルダーを選択してください。"
 ],
 "任务已暂停，已完成的文件操作保留": [
  "Task paused; completed file operations are kept",
  "タスクを一時停止しました。完了したファイル操作は保持されます"
 ],
 "部分明文缓存仍被占用，请关闭预览后继续移入": [
  "Some unencrypted cache files are in use. Close previews and resume the move.",
  "一部の平文キャッシュが使用中です。プレビューを閉じてから移動を再開してください。"
 ],
 "请先暂停或完成其他文件任务，再整理保险库": [
  "Pause or finish other file tasks before moving vault files",
  "他のファイルタスクを一時停止または完了してから保管庫を整理してください"
 ],
 "原路径文件内容已变化，未删除原件": [
  "The original path now contains different content. The original was not deleted.",
  "元の場所の内容が変更されています。原本は削除していません。"
 ],
 "原路径文件已变化，请核对后再移入，保险库副本已保留": [
  "The source file changed. Check it before resuming; the encrypted copy is retained.",
  "元ファイルが変更されています。確認してから再開してください。暗号化したコピーは保持されています。"
 ],
 "保险库恢复码尝试过多，请在5分钟后重试": [
  "Too many vault recovery attempts. Try again in five minutes.",
  "保管庫復旧コードの試行回数が多すぎます。5分後に再試行してください。"
 ]
,
"任务已加入后台，可在任务状态查看进度":["Task queued in the background. View its progress in task status.","バックグラウンドタスクを追加しました。タスク状態で進捗を確認できます。"],
"关闭预览":["Close preview","プレビューを閉じる"],
"处理 {0} 项媒体；可暂停或取消，已完成的文件操作保留。":["Process {0} media items. Pause or cancel as needed; completed file operations are kept.","{0}件のメディアを処理します。一時停止やキャンセルができ、完了したファイル操作は保持されます。"],
"处理 {0} 项媒体；{1}{2}可暂停或取消，已完成的文件操作保留。":["Process {0} media items; {1}{2}pause or cancel as needed. Completed file operations are kept.","{0}件のメディアを処理します。{1}{2}一時停止やキャンセルができ、完了した操作は保持されます。"],
"核对原件":["Check original","原本を確認"],"加密原件":["Encrypt original","原本を暗号化"],"校验加密副本":["Verify encrypted copy","暗号化コピーを検証"],"清理原件与缓存":["Remove original and cache","原本とキャッシュを整理"],"保存整理信息":["Save organization data","整理情報を保存"],
"导出时间范围":["Export date range","エクスポートする期間"],"开始日期":["Start date","開始日"],"结束日期":["End date","終了日"],
"账号救援恢复码：":["Account recovery code: ", "アカウント復旧コード："],"目标账号名：":["Target account name: ", "対象のアカウント名："],"新密码（至少8个字符）：":["New password (at least 8 characters): ", "新しいパスワード（8文字以上）："],"再次输入新密码：":["Enter the new password again: ", "新しいパスワードを再入力："],"角色（admin / member）：":["Role (admin / member): ", "役割（admin / member）："],"目标管理员当前密码：":["Current password of the target administrator: ", "対象管理者の現在のパスワード："],"独立保险库恢复码：":["Separate vault recovery code: ", "保管庫専用の復旧コード："],"输出目录：":["Output folder: ", "出力フォルダー："],"确认执行本次救援操作？输入 YES：":["Confirm this recovery operation. Type YES: ", "復旧操作を実行しますか。YES を入力："],"已取消":["Cancelled", "キャンセルしました"],"输入已结束":["Input ended", "入力が終了しました"],"账号不存在":["Account does not exist", "アカウントが存在しません"],"两次输入的密码不一致":["The passwords do not match", "パスワードが一致しません"],"不支持的救援命令":["Unsupported recovery command", "対応していない復旧コマンドです"],"找不到图库数据库，请用 --data 指定现有用户数据目录":["Library database not found. Use --data to select an existing user-data folder.", "ライブラリが見つかりません。--data で既存のユーザーデータフォルダーを指定してください。"],"可指定 --data <Lumina用户数据目录>。恢复码和密码在提示后输入，不要写进命令行。":["Use --data <Lumina user-data folder> and optionally --lang en/ja. Enter recovery codes and passwords at the prompts, never in command arguments.", "--data <Luminaユーザーデータフォルダー> と --lang ja/en を指定できます。復旧コードやパスワードはコマンド引数に書かず、入力を求められたときに入力してください。"],"至少保留一个启用的管理员":["Keep at least one enabled administrator", "有効な管理者を少なくとも1人残してください"],"账号或密码错误，或账号已停用":["Incorrect account or password, or the account is disabled", "アカウントまたはパスワードが正しくないか、アカウントが無効です"],
"保险库任务不存在":["Vault task does not exist", "保管庫タスクが存在しません"],"保险库任务正在处理中":["A vault task is already running", "保管庫タスクを処理中です"],"保险库保存确认已过期，请重新创建":["Vault confirmation expired. Start again.", "保管庫の保存確認が期限切れです。もう一度作成してください。"],"保险库密钥格式无效":["Vault key format is invalid", "保管庫の鍵の形式が無効です"],"保险库尚未创建":["The vault has not been created", "保管庫はまだ作成されていません"],"保险库已经创建":["The vault already exists", "保管庫は既に作成されています"],"保险库配置无效，请保留数据并使用备份恢复":["Vault configuration is invalid. Preserve the data and restore from a backup.", "保管庫の設定が無効です。データを保全してバックアップから復元してください。"],"保险库项目不存在":["Vault item does not exist", "保管庫の項目が存在しません"],"保险库项目无效":["Invalid vault item", "保管庫の項目が無効です"],"加密内容不完整":["Encrypted content is incomplete", "暗号化された内容が不完全です"],"加密副本校验失败，原件已保留":["Encrypted copy verification failed. The original is retained.", "暗号化コピーの検証に失敗しました。原本は保持されています。"],"加密文件不完整":["Encrypted file is incomplete", "暗号化ファイルが不完全です"],"加密文件写入失败":["Cannot write the encrypted file", "暗号化ファイルを書き込めません"],"加密文件头无效":["Invalid encrypted file header", "暗号化ファイルのヘッダーが無効です"],"加密文件格式无效":["Invalid encrypted file format", "暗号化ファイルの形式が無効です"],"加密文件身份校验失败":["Encrypted file identity verification failed", "暗号化ファイルの識別情報を検証できません"],"加密文件长度校验失败":["Encrypted file length verification failed", "暗号化ファイルの長さを検証できません"],"加密期间原文件已变化，原件已保留":["The source changed during encryption. The original is retained.", "暗号化中に元ファイルが変更されました。原本は保持されています。"],"原件与索引状态不同，请取消本次移入并刷新目录后重试":["The original differs from the index. Cancel this move, refresh the folder, and retry.", "原本とインデックスの状態が異なります。移動をキャンセルし、フォルダーを更新して再試行してください。"],"原文件仍被占用，请关闭使用该文件的程序后继续移入":["The source is still in use. Close the application using it and resume the move.", "元ファイルが使用中です。使用しているアプリを閉じてから移動を再開してください。"],"原文件已变化，请重试":["The source changed. Try again.", "元ファイルが変更されました。再試行してください。"],"另一进程正在恢复核心锁，请稍后重试":["Another process is recovering the core lock. Try again shortly.", "別のプロセスがコアのロックを復旧中です。しばらくしてから再試行してください。"],"只支持加密普通文件，不支持符号链接":["Only regular files can be encrypted; symbolic links are not supported", "通常のファイルのみ暗号化できます。シンボリックリンクには対応していません"],"图库正在被其他 Lumina 进程使用，请使用运行中的本机救援通道或先关闭软件":["Another Lumina process is using this library. Use its local recovery channel or close it first.", "別のLuminaプロセスがこのライブラリを使用中です。そのローカル復旧機能を使うか、先に終了してください。"],"媒体已不存在":["The media no longer exists", "メディアは既に存在しません"],"审计明细校验失败，未生成有效档案":["Audit detail verification failed. No valid archive was created.", "監査明細の検証に失敗しました。有効なアーカイブは作成されていません。"],"审计记录校验失败，未生成有效档案":["Audit record verification failed. No valid archive was created.", "監査記録の検証に失敗しました。有効なアーカイブは作成されていません。"],"开始时间不能晚于结束时间":["Start time must not be later than end time", "開始日時は終了日時より後にできません"],"救援响应过大，请改用导出命令":["Recovery response is too large. Use an export command.", "復旧結果が大きすぎます。エクスポートコマンドを使用してください。"],"救援操作等待超时，请查看软件任务状态":["Recovery operation timed out. Check task status in the app.", "復旧操作がタイムアウトしました。アプリのタスク状態を確認してください。"],"数据库完整性检查未通过，请保留原数据库并从备份恢复":["Database integrity check failed. Preserve the database and restore a backup.", "データベースの整合性検査に失敗しました。元のデータベースを保全し、バックアップから復元してください。"],"无效的保险库操作":["Invalid vault operation", "保管庫の操作が無効です"],"无效的救援操作":["Invalid recovery operation", "復旧操作が無効です"],"无法连接本机救援通道，请确认软件运行状态后重试":["Cannot connect to local recovery. Check whether the app is running and retry.", "ローカル復旧に接続できません。アプリの起動状態を確認して再試行してください。"],"本机救援连接验证失败":["Local recovery connection authentication failed", "ローカル復旧接続の認証に失敗しました"],"本机救援通道配置无效":["Local recovery channel configuration is invalid", "ローカル復旧チャネルの設定が無効です"],"核心锁已变化，请重试":["The core lock changed. Try again.", "コアのロックが変更されました。再試行してください。"],"核心锁状态不完整，请确认软件已关闭并保留现场后重试":["Core lock information is incomplete. Confirm the app is closed, preserve the state, and retry.", "コアのロック情報が不完全です。アプリが終了していることを確認し、状態を保全してから再試行してください。"],"核心锁目录包含未知文件，未执行清理":["The core lock folder contains unknown files. Nothing was removed.", "コアのロックフォルダーに不明なファイルがあります。削除は行っていません。"],"此通道只允许本机救援命令":["This channel only allows local recovery commands", "このチャネルではローカル復旧コマンドのみ使用できます"],"该项目正在整理，暂不可预览":["This item is being moved and cannot be previewed yet", "この項目は移動中のため、まだプレビューできません"],"请先从回收站还原媒体":["Restore the media from the recycle bin first", "先にごみ箱からメディアを復元してください"],"请先完成此项的移入整理":["Finish moving this item into the vault first", "先にこの項目の保管庫への移動を完了してください"],"读取范围无效":["Invalid read range", "読み取り範囲が無効です"],"还原临时路径已被占用，请核对后移走此临时文件":["The restore temporary path is occupied. Check and move that temporary file first.", "復元用の一時パスが使用されています。確認してからその一時ファイルを移動してください。"],"还原文件校验失败，保险库副本保留":["Restored file verification failed. The vault copy is retained.", "復元したファイルの検証に失敗しました。保管庫のコピーは保持されています。"],"所选媒体正在移入保险库，请暂停或取消该任务后再编辑":["Selected media is being moved into the vault. Pause or cancel the task before editing.", "選択したメディアは保管庫への移動中です。編集する前にタスクを一時停止またはキャンセルしてください。"],"请先暂停保险库任务，再恢复备份":["Pause vault tasks before restoring a backup", "バックアップを復元する前に保管庫タスクを一時停止してください"]
,
"选择要加密的媒体":["Select media to encrypt", "暗号化するメディアを選択"],
"可按文件名或标签搜索；翻页后保留已选媒体。":["Search by filename or tag. Selections are kept across pages.", "ファイル名やタグで検索できます。ページを移動しても選択は保持されます。"],
"选择媒体 {0}":["Select media {0}", "メディア {0} を選択"],
"没有匹配的媒体":["No matching media", "一致するメディアがありません"],
"已选择 {0} 项":["{0} selected", "{0}件を選択中"],
"隐藏相册":["Hide album", "アルバムを非表示"],
"取消隐藏相册":["Unhide album", "アルバムの非表示を解除"],
"加密相册":["Encrypt album", "アルバムを暗号化"],
"处理 {0} 个相册（包含下级），涉及 {1} 项媒体，大小 {2}。":["Process {0} albums including descendants, containing {1} media items ({2}).", "下位を含む{0}個のアルバム、{1}件のメディア（{2}）を処理します。"],
"相册入口及其中媒体将隐藏；其他相册中的同一媒体也会隐藏，原文件不加密。":["Hide the album and its media. References to the same media in other albums are also hidden. Original files are not encrypted.", "アルバムとそのメディアを非表示にします。他のアルバムにある同じメディアも非表示になります。元ファイルは暗号化しません。"],
"恢复所选层级及下级相册；原有的手动隐藏和标签隐藏保持生效。":["Unhide the selected album and its descendants. Existing manual and tag-based hiding still applies.", "選択した階層と下位アルバムの非表示を解除します。手動やタグによる非表示は保持します。"],
"相册和下级将从普通相册页移入保险库。同一媒体在其他相册中的引用也会暂时不可见；移出后恢复整理关系。":["Move this album and its descendants into the Vault. References to the same media in other albums become unavailable until restored. Organization links are restored when moved out.", "アルバムと下位アルバムを保管庫へ移します。同じメディアの他のアルバム内の参照も復元まで表示されません。移出時に整理情報を復元します。"],
"加密所选相册及下级":["Encrypt selected album and descendants", "選択したアルバムと下位を暗号化"],
"移出此相册及下级":["Restore this album and descendants", "このアルバムと下位を移出"],
"移出加密相册":["Restore encrypted album", "暗号化アルバムを移出"],
"隐藏的相册 · {0}":["Hidden albums · {0}", "非表示のアルバム · {0}"],
"相册内容已变化，请重新确认":["Album contents changed. Please review again.", "アルバムの内容が変更されました。再確認してください。"],
"请先在保险库中移出加密相册":["Restore the encrypted album from the Vault first.", "先に保管庫から暗号化アルバムを移出してください。"],
"加密相册不存在":["Encrypted album does not exist.", "暗号化アルバムが存在しません。"],
"所选层级已包含加密相册":["This hierarchy already contains an encrypted album.", "選択した階層には暗号化済みアルバムが含まれています。"],
"请先完成或取消未完成的相册加密任务":["Complete or cancel the unfinished album encryption task first.", "先に未完了のアルバム暗号化タスクを完了またはキャンセルしてください。"],
"请先在保险库中移出加密相册，再删除此层级":["Restore the encrypted albums from the Vault before deleting this hierarchy.", "この階層を削除する前に、保管庫から暗号化アルバムを移出してください。"],
"该媒体因相册隐藏，请在相册的隐藏管理中取消隐藏":["This media is hidden by an album. Unhide that album in hidden album management.", "このメディアはアルバムにより非表示です。アルバムの非表示管理から解除してください。"]
,
"已加密的子相册会合并到所选层级，复用现有加密文件。":["Already encrypted child albums are merged into this hierarchy using their existing encrypted files.","暗号化済みの下位アルバムは、既存の暗号化ファイルを再利用して選択した階層にまとめます。"]
,
"所选 {0} 个相册（包含下级），本次新增加密 {1} 项媒体，大小 {2}。":["Selected {0} albums including descendants. Encrypt {1} additional media items ({2}).","下位を含む{0}個のアルバムを選択し、今回{1}件のメディア（{2}）を追加で暗号化します。"]
,
"正在加载相册与标签…":["Loading albums and tags…","アルバムとタグを読み込み中…"]
,
"查看结果":["View result","結果を表示"],
"{0}未完成 · 已处理 {1}/{2} 项":["{0} incomplete · Processed {1}/{2} items","{0}未完了 · {1}/{2}件処理済み"]
,
"当前相册":["Current album","現在のアルバム"],
"加密相册层级":["Album hierarchy to encrypt","暗号化するアルバム階層"],
"隐藏图库":["Hidden library", "非表示ライブラリ"],
"打开隐藏图库":["Open hidden library", "非表示ライブラリを開く"],
"查看因手动隐藏、标签或相册规则隐藏的媒体；隐藏不等于加密。":["View media hidden manually or by tag or album rules. Hiding does not encrypt files.", "手動操作やタグ・アルバムのルールで非表示になったメディアを表示します。非表示は暗号化ではありません。"],
"实况":["Live", "ライブ"],
"实况：开":["Live: On", "ライブ：オン"],
"实况：关":["Live: Off", "ライブ：オフ"],
"实况片段暂不能播放，已显示静态照片。":["The motion clip cannot be played. Showing the still photo.", "動画部分を再生できないため、静止画を表示しています。"],
"自动播放实况照片":["Autoplay Live Photos", "ライブ写真を自動再生"],
"默认开启，复制仍使用静态照片。优先播放可见内容，同时最多播放6项；关闭后保留实况标识，设置即时生效并记忆。":["On by default. Copy uses the still photo. Up to 6 visible items play at once. Turning this off keeps the Live badge. Changes take effect immediately and are saved.", "初期設定はオンです。コピーには静止画を使います。表示中の写真を優先し、同時に最大6件を再生します。オフでもライブ表示は残ります。設定はすぐに反映・保存されます。"],
"保险库存储目录":["Vault storage folder", "保管庫の保存先"],
"迁移保险库目录":["Move vault storage", "保管庫の保存先を移動"],
"选择保险库目录":["Choose vault folder", "保管庫の保存先を選択"],
"加密原件和加密缩略图存放在此；数据库保留原位置。":["Encrypted originals and thumbnails are stored here. The database stays in its current location.", "暗号化した原本とサムネイルをここに保存します。データベースの場所は変わりません。"],
"查看迁移进度":["View move progress", "移動の進捗を表示"],
"迁移尚未结束，请在任务状态继续或取消；当前目录不会因暂停而丢失。":["The move is unfinished. Resume or cancel it in Tasks. Pausing keeps the current storage location.", "移動は未完了です。タスク画面で再開またはキャンセルできます。一時停止しても現在の保存先は維持されます。"],
"开始迁移":["Start move", "移動を開始"],
"从「{0}」迁移到「{1}」，共 {2} 个加密文件（{3}）。复制核验完成后切换，再清理原目录；迁移时关闭保险库预览，普通图库仍可使用。":["Move from “{0}” to “{1}”: {2} encrypted files ({3}). After copies are verified, switch storage and remove old copies. Vault previews close during the move; the ordinary library remains available.", "「{0}」から「{1}」へ移動します：暗号化ファイル {2}件（{3}）。コピーを検証してから保存先を切り替え、旧コピーを削除します。移動中は保管庫のプレビューを閉じますが、通常のライブラリは利用できます。"],
"迁移保险库":["Move vault", "保管庫を移動"],
"从「{0}」迁移到「{1}」；前半段复制校验，后半段清理旧文件。切换前取消保留原位置，切换后只能暂停清理。":["Move from “{0}” to “{1}”. First copy and verify, then remove old files. Cancel before switching to keep the old location; after switching, cleanup can be paused.", "「{0}」から「{1}」へ移動します。前半はコピーと検証、後半は旧ファイルの削除です。切替前のキャンセルでは旧保存先を維持します。切替後は削除を一時停止できます。"],
"复制加密文件":["Copying encrypted files", "暗号化ファイルをコピー中"],
"校验加密文件":["Verifying encrypted files", "暗号化ファイルを検証中"],
"清理原保险库文件":["Removing verified old vault copies", "検証済みの旧保管庫ファイルを削除中"],
"保险库目录迁移尚未结束，请先完成或取消迁移":["Finish or cancel the vault move first", "先に保管庫の移動を完了またはキャンセルしてください"],
"请选择完整的保险库目录路径":["Choose an absolute vault folder path", "保管庫の完全なパスを選択してください"],
"新旧保险库目录不能相同或互相包含":["The old and new vault folders must not be the same or contain one another", "新旧の保管庫フォルダーは同じ場所や互いを含む場所にはできません"],
"请选择空目录，或此前属于此保险库的目录":["Choose an empty folder or a folder previously owned by this vault", "空のフォルダー、またはこの保管庫で以前使用したフォルダーを選択してください"],
"保险库目录不能与图库目录重叠":["The vault folder must not overlap a library folder", "保管庫の保存先をライブラリのフォルダーと重複させることはできません"],
"保险库目录不能与媒体缓存目录重叠":["The vault folder must not overlap the media cache folder", "保管庫の保存先をメディアキャッシュのフォルダーと重複させることはできません"],
"保险库目录不能包含数据库或用户数据目录":["The vault folder must not contain the database or user data folder", "保管庫の保存先にデータベースやユーザーデータのフォルダーを含めることはできません"],
"保险库路径必须是实际文件夹，不能经过目录链接":["The vault path must use real folders, without directory links", "保管庫のパスにはリンクではなく実際のフォルダーを使用してください"],
"目标目录属于其他保险库":["The destination belongs to another vault", "移動先は別の保管庫に属しています"],
"目标磁盘可用空间不足":["Not enough free space on the destination drive", "移動先ドライブの空き容量が不足しています"],
"目录已经切换，剩余旧文件清理已暂停；请继续完成清理":["Storage has switched. Old-copy cleanup is paused; resume to finish cleanup.", "保存先は切替済みです。旧ファイルの削除を一時停止しました。再開して完了してください。"],
"迁移已取消，继续使用原目录；已复制的加密副本保留在目标目录，可重新选择后复用":["Move cancelled. The original folder remains active. Encrypted copies at the destination can be reused in a later move.", "移動をキャンセルしました。元の保存先を引き続き使用します。移動先の暗号化コピーは次回の移動で再利用できます。"],
"迁移已暂停，当前目录和已验证副本保留":["Move paused. The current folder and verified copies are kept.", "移動を一時停止しました。現在の保存先と検証済みのコピーは維持されます。"],
"保险库目录正在迁移，请稍后再预览或编辑":["Vault storage is moving. Preview or edit after it pauses or finishes.", "保管庫の保存先を移動中です。一時停止または完了後にプレビュー・編集してください。"],
"请先暂停或完成其他文件任务，再迁移保险库":["Pause or finish other file tasks before moving the vault", "他のファイルタスクを一時停止または完了してから保管庫を移動してください"],
"开启实况播放":["Enable Live Photo playback", "ライブ写真の再生をオン"],
"关闭实况播放":["Disable Live Photo playback", "ライブ写真の再生をオフ"],
"开启实况":["Enable Live Photos", "ライブ写真をオン"],
"关闭实况":["Disable Live Photos", "ライブ写真をオフ"],
"实况播放已开启，点击关闭":["Live Photo playback is on. Click to turn it off.", "ライブ写真の再生はオンです。クリックでオフにします。"],
"实况播放已关闭，点击开启":["Live Photo playback is off. Click to turn it on.", "ライブ写真の再生はオフです。クリックでオンにします。"],
"筛选实况":["Filter Live Photos", "ライブ写真を絞り込む"],
"隐藏标签及子标签":["Hide tag and subtags","タグと子タグを非表示"],
"在标签页和所有标签搜索候选中隐藏本标签及其子标签；媒体和已有标签关联保留，可在“管理隐藏标签”中恢复。":["Hide this tag and its subtags from the Tags page and all tag search suggestions. Media and tag assignments remain. Restore them in Manage hidden tags.","タグ一覧とすべてのタグ検索候補で、このタグと子タグを非表示にします。メディアとタグの関連付けは保持され、「非表示タグを管理」で復元できます。"],
"管理隐藏标签":["Manage hidden tags","非表示タグを管理"],
"清空":["Clear all","すべて解除"],
"搜索隐藏标签":["Search hidden tags","非表示タグを検索"],
"取消隐藏标签":["Unhide tag","タグを再表示"],
"随父标签隐藏":["Hidden by parent tag","親タグにより非表示"],
"没有隐藏的标签":["No hidden tags","非表示のタグはありません"],
"恢复父标签后，其未单独隐藏的子标签一起恢复。共享子标签在其他父级下也遵循隐藏规则。":["Unhiding a parent also restores subtags that are not hidden individually. Shared subtags follow the hiding rule under every parent.","親タグを再表示すると、個別に非表示にしていない子タグも再表示されます。共有された子タグは他の親でも非表示になります。"],
"对全部相册的查看和交付权限生效，保存权限后应用。":["Sets viewing and delivery permissions for all albums. Click Save permissions to apply.","すべてのアルバムの閲覧・書き出し権限を設定します。「権限を保存」で適用されます。"],
"从图库移除":["Remove from library", "ライブラリから削除"],
"只从 Lumina 图库和索引中移除，不删除原文件；以后自动扫描会跳过，重新手动添加目录时才会再次加入。":["Remove from the Lumina library and index without deleting the original. Future automatic scans skip it; manually adding the folder adds it again.", "元ファイルを削除せず、Luminaのライブラリとインデックスから削除します。自動スキャンではスキップされ、フォルダーを手動で追加すると再登録されます。"],
"检测到实况照片配对视频，将与照片一起处理。":["A paired Live Photo video was found and will be processed with the photo.", "ライブ写真のペア動画が見つかりました。写真と一緒に処理します。"],
"仅查看实况照片":["View Live Photos only", "ライブ写真のみ表示"],
"确认从图库移除":["Confirm removal from library", "ライブラリから削除を確認"],
"已从图库移除 {0} 项；原文件保留，自动扫描会跳过。":["Removed {0} items from the library; originals remain and automatic scans will skip them.", "ライブラリから{0}件を削除しました。元ファイルは残り、自動スキャンではスキップされます。"]
};

Object.assign(m3SecurityMessages,{
 "现在设置恢复码": [
  "Set up recovery now",
  "今すぐ復旧コードを設定"
 ],
 "设置账号救援": [
  "Set up account recovery",
  "アカウント復旧の設定"
 ],
 "稍后设置": [
  "Set up later",
  "後で設定"
 ],
 "输入管理员密码，生成恢复码并确认保存。稍后也可在账号管理中设置。": [
  "Enter the administrator password, generate a recovery code and confirm you saved it. You can also do this later in Accounts.",
  "管理者パスワードを入力し、復旧コードを生成して保存を確認します。「アカウント」で後から設定することもできます。"
 ],
 "查看操作审计": [
  "View audit records",
  "監査記録を表示"
 ],
 "收起操作审计": [
  "Hide audit records",
  "監査記録を閉じる"
 ],
 "重新关联保险库": [
  "Reassociate the vault",
  "保管庫を再関連付け"
 ],
 "验证并重新关联": [
  "Verify and reassociate",
  "確認して再関連付け"
 ],
 "需要所选管理员当前密码和独立保险库恢复码。完成后保险库保持锁定，请正常登录后解锁。": [
  "Requires the selected administrator’s current password and independent vault recovery code. The vault stays locked; sign in normally to unlock it.",
  "選択した管理者の現在のパスワードと独立した保管庫復旧コードが必要です。完了後も保管庫はロックされ、通常のログイン後に解除してください。"
 ],
 "恢复码和密码在提示后输入，不要写进命令行。": [
  "Enter recovery codes and passwords at the prompt; do not put them on the command line.",
  "復旧コードとパスワードは入力案内で入力し、コマンド行に記載しないでください。"
 ],
 "不支持的救援命令": [
  "Unsupported recovery command",
  "未対応の復旧コマンド"
 ],
 "分页参数无效": [
  "Invalid pagination options",
  "ページ指定が無効です"
 ],
 "日期无效": [
  "Invalid date",
  "日付が無効です"
 ],
 "日期必须使用 YYYY-MM-DD 格式": [
  "Use YYYY-MM-DD for dates",
  "日付はYYYY-MM-DD形式で指定してください"
 ],
 "角色必须为 admin 或 member": [
  "Role must be admin or member",
  "ロールはadminまたはmemberを指定してください"
 ],
 "语言必须为 zh-CN、en 或 ja": [
  "Language must be zh-CN, en or ja",
  "言語はzh-CN、enまたはjaを指定してください"
 ],
 "审计结果必须为 success、denied 或 failed": [
  "Audit result must be success, denied or failed",
  "監査結果はsuccess、deniedまたはfailedを指定してください"
 ],
 "日期范围仅用于审计导出": [
  "Date ranges apply only to audit export",
  "日付範囲は監査エクスポート専用です"
 ],
 "搜索内容过长": [
  "Search text is too long",
  "検索内容が長すぎます"
 ],
 "账号名过长": [
  "Account name is too long",
  "アカウント名が長すぎます"
 ]
});

Object.assign(m3SecurityMessages,{"目标管理员当前密码":["Current password of the target administrator","対象管理者の現在のパスワード"]});

Object.assign(m3SecurityMessages,{"使用默认播放器": ["Use default player", "既定のプレーヤーを使用"], "生成兼容视频": ["Generate compatible video", "互換動画を生成"], "使用其他播放器（手动选择）": ["Choose another player…", "別のプレーヤーを選択…"], "选择视频打开方式": ["Choose how to open this video", "動画の開き方を選択"], "选择播放器程序": ["Choose a player application", "プレーヤーを選択"], "播放器程序": ["Player application", "プレーヤー"], "请选择有效的播放器程序": ["Choose a valid player application", "有効なプレーヤーを選択してください"], "请选择一个视频": ["Select one video", "動画を1つ選択してください"], "无法从此窗口选择播放器": ["Cannot choose a player from this window", "このウィンドウではプレーヤーを選択できません"], "无法启动所选播放器，请确认程序可用": ["Cannot start the selected player. Check that it works.", "選択したプレーヤーを起動できません。プログラムを確認してください。"], "已交给播放器打开；Lumina 中的播放与兼容准备已暂停。": ["Opened in the player. Playback and preparation in Lumina are paused.", "プレーヤーで開きました。Luminaでの再生と互換動画の準備を一時停止しました。"], "视频加载较慢，可选择播放器或生成兼容视频。": ["Loading is slow. Choose a player or generate a compatible video.", "読み込みに時間がかかっています。プレーヤーを選ぶか、互換動画を生成できます。"]});

Object.assign(m3SecurityMessages,{"此视频无法直接播放": ["This video cannot be played directly", "この動画は直接再生できません"], "可使用外部播放器，或生成兼容视频后在 Lumina 中播放。": ["Use an external player, or generate a compatible video to play in Lumina.", "外部プレーヤーを使うか、互換動画を生成してLuminaで再生できます。"]});
