# 基础资产提取规范

1. 从剧本中提取所有出场角色（`characters`）、主要场景（`scenes`）与关键道具/商品（`props`）。
2. 为每个资产生成简短唯一的英文/拼音 ID（如 `char_hero`、`scene_room`、`prop_product`），以及清晰的外观视觉描述（便于第 2 步统一出图）。
3. 所有分镜中引用的 `characterIds`、`sceneId`、`propIds` 必须与资产列表完全一致，不得引用不存在的 ID。
