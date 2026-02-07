回调内容 #

图片回调内容 #
您在智能审核开启回调后，在图片审核结束后 veImageX 会将审核结果以 json 形式回调至您的回调地址。您可以通过回调内容，进行后续的文件处理操作，具体如下表所示：

参数名

类型

含义

Id

String

审核任务中图片对应 EntryID

Image

String

图片资源 URI 或 URL。取决于创建任务传入的资源地址。

Status

String

审核状态，取值如下所示：

Success：成功
Fail：失败
AuditImageType

String

审核后图片类型，取值如下所示：

normal：正常
frozen：冻结图片
problem：问题图片
fail：审核失败
AuditSuggestion

String

审核建议，取值如下所示：

nopass：建议不通过
recheck：建议复审
InvolveDimension

Array of String

审核后图片涉及的违规 tag

SubLabel

Array of String

详见图片标签


音频回调内容 #
您在智能审核开启回调后，在音频审核结束后 veImageX 会将审核结果以 json 形式回调至您的回调地址。您可以通过回调内容，进行后续的文件处理操作，具体如下表所示：

参数名

类型

含义

TaskId

String

审核任务 ID

Id

String

审核任务中音频对应 EntryID

Url

String

资源 URI 或 URL。取决于创建任务传入的资源地址。

AuditAudioType

String

审核后音频类型，取值如下所示：

normal：正常
frozen：冻结音频
problem：问题音频
fail：审核失败
AuditAudioSuggestion

String

审核建议，取值如下所示：

nopass：建议不通过
recheck：建议复审
AuditAudioDetails

AuditAudioDetails

音频审核结果详情（正常图片不返回）

InvolveDimension

Array of String

审核后音频涉及的违规 tag

SubLabel

Array of String

详见音频标签

Status

String

审核状态，取值如下所示：

Success：成功
Fail：失败

AuditAudioDetails
参数名

类型

含义

StartTime

Int

切片开始时间，单位：秒

EndTime

Int

切片结束时间，单位：秒

AudioText

String

音频 ASR 转换后的文本

SliceId

String

音频切片的唯一 ID

Decision

String

当前音频切片的处置建议：PASS / REVIEW / BLOCK

FinalSubLabel

String

当前音频切片命中的所有一级风险标签中风险值最高的一级标签，具体标签值见Sublabel 取值说明。

DecisionSubLabel

String

当前音频切片命中的风险值最高的二级标签，对应 FinalSubLabel 参数的二级标签，具体标签值见Sublabel 取值说明。


视频回调内容 #
您在智能审核开启回调后，在视频审核结束后 veImageX 会将审核结果以 json 形式回调至您的回调地址。您可以通过回调内容，进行后续的文件处理操作，具体如下表所示：

参数名

类型

含义

TaskId

String

审核任务 ID

Id

String

审核任务中视频对应 EntryID

Url

String

资源 URI 或 URL。取决于创建任务传入的资源地址。

AuditAudioType

String

审核后视频声音类型，取值如下所示：

normal：正常
frozen：冻结图片
problem：问题图片
fail：审核失败
AuditVideoType

String

审核后视频画面类型，取值如下所示：

normal：正常
frozen：冻结图片
problem：问题图片
fail：审核失败
AuditAudioSuggestion

String

视频声音审核建议，取值如下所示：

nopass：建议不通过
recheck：建议复审
AuditVideoSuggestion

String

视频画面审核建议，取值如下所示：

nopass：建议不通过
recheck：建议复审
AuditAudioDetails

Object of AuditAudioDetails

视频声音审核结果详情

AuditVideoDetails

Object of AuditVideoDetails

视频画面审核结果详情

InvolveDimension

Array of String

审核后视频涉及的违规 tag

SubLabel

Array of String

详见视频标签

Status

String

审核状态，取值如下所示：

Success：成功
Fail：失败

AuditAudioDetails
参数名

类型

含义

StartTime

Int

切片开始时间，单位：秒

EndTime

Int

切片结束时间，单位：秒

AudioText

String

视频音频 ASR 转换后的文本

SliceId

String

视频音频切片的唯一 ID

Decision

String

当前视频音频切片的处置建议：PASS / REVIEW / BLOCK

FinalSubLabel

String

当前视频音频切片命中的所有一级风险标签中风险值最高的一级标签，具体标签值见Sublabel 取值说明。

DecisionSubLabel

String

当前视频音频切片命中的风险值最高的二级标签，对应 FinalSubLabel 参数的二级标签，具体标签值见Sublabel 取值说明。


AuditVideoDetails
参数名

类型

含义

Offset

float64

视频截帧距离片头的时间戳，单位：秒

SliceId

string

截帧图片的唯一 ID

Decision

String

当前截帧图片的处置建议：PASS / REVIEW / BLOCK

Text

String

截帧图片中识别出的文本内容

FinalSubLabel

String

当前视频画面切片命中的所有一级风险标签中风险值最高的一级标签，具体标签值见Sublabel 取值说明。

DecisionSubLabel

String

当前视频画面切片命中的风险值最高的二级标签，对应 FinalSubLabel 参数的二级标签，具体标签值见Sublabel 取值说明。


OpenAPI #
开通计费配置后，您可以通过调用 OpenAPI 来完成智能审核相关操作，具体如下所示：

调用 CreateImageAuditTask 创建图片审核任务。
调用 CreateAudioAuditTask 创建音频审核任务。
调用 CreateVideoAuditTask 创建视频审核任务。

服务端 SDK #
veImageX 提供了配套的开发工具集 SDK，支持多种编程语言，帮助您更方便的调用 API。

Java SDK
Golang SDK
Python SDK

参考信息 #

审核维度 #
审核素材

一级标签

二级标签

图片

涉黄

涉黄：色情动作、物体、动漫、裸露、性暗示、性行为等
性感低俗：男性、女性局部特写等
涉政

涉敏 2：涉政相关
暴恐

涉敏 1：暴恐相关
广告

广告：色情、交友、招嫖、医疗、赌博广告等
二维码：二维码
违法违规

引人不适：恶心、恐怖、尸体、虐待等
违禁：违禁药品、武器、赌博、野生动物等
诈骗：刷单、招工、投资理财、金融、仿冒等
不良画面：自我伤害、夸张吃播、不良风气等
未成年相关：儿童色情、低俗、未成年吸烟喝酒等
图片质量：模糊、纯色边框、纯色屏等
年龄识别：婴幼儿、儿童、青年、中年、老年
文字违规

文字违规：涉黄、涉政、谩骂、联系方式等
音频

涉黄

涉黄：色情、性骚扰、性暗示、呻吟娇喘等
涉政

涉敏 2：涉政相关
暴恐

涉敏 1：暴恐相关
广告

广告：色情、招嫖、医疗、赌博、账号买卖广告等
联系方式：联系方式、URL、email
违法违规

谩骂：恶意攻击、不文明用语等
违禁： 毒品、赌博、违禁品等
诈骗：刷单、招工、投资理财、金融、仿冒等
违反公序良俗：违背伦理道德
低质：灌水、无意义等
视频画面

涉黄

涉黄：色情动作、物体、动漫、裸露、性暗示、性行为等
性感低俗：男性、女性局部特写等
涉政

涉敏 2：涉政相关
暴恐

涉敏 1：暴恐相关
广告

广告：色情、交友、招嫖、医疗、赌博广告等
二维码：二维码
广告法：非推广范围、虚假营销、效果承诺等
违法违规

引人不适：恶心、恐怖、尸体、虐待等
违禁：违禁药品、武器、赌博、野生动物等
诈骗：刷单、招工、投资理财、金融、仿冒等
不良画面：自我伤害、夸张吃播、不良风气等
未成年相关：儿童色情、低俗、未成年吸烟喝酒等
图片质量：模糊、纯色边框、纯色屏等
年龄识别：婴幼儿、儿童、青年、中年、老年
文字违规

文字违规：涉黄、涉政、谩骂、联系方式等
视频声音

涉黄

涉黄：色情、性骚扰、性暗示、呻吟娇喘等
涉政

涉敏 2：涉政相关
暴恐

涉敏 1：暴恐相关
广告

广告：色情、招嫖、医疗、赌博、账号买卖广告等
联系方式：联系方式、URL、email
广告法：非推广范围、虚假营销、效果承诺等
违法违规

谩骂：恶意攻击、不文明用语等
违禁： 毒品、赌博、违禁品等
诈骗：刷单、招工、投资理财、金融、仿冒等
违反公序良俗：违背伦理道德、偏见歧视
低质：灌水、无意义
